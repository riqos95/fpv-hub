import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestUser, deleteTestUsers, managementAvailable, sql } from "../helpers/management";

/**
 * Zgłoszenia części przez bezpośrednie API (klucz publiczny): zgłoszenie zawsze „pending”,
 * bez flag katalogu, niewidoczne publicznie, rozpatrzenie tylko przez staff z MFA (tu: bez MFA = odmowa).
 * Pełną ścieżkę z MFA (aal2) sprawdza pgTAP (08_components_catalog).
 */
const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const enabled = Boolean(url && anonKey && managementAvailable);
const TAG = "cmp";

const mk = (): SupabaseClient => createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });

async function login() {
  const account = await createTestUser(TAG);
  const client = mk();
  const { data, error } = await client.auth.signInWithPassword({ email: account.email, password: account.password });
  if (error || !data.user) throw new Error(`signIn failed: ${error?.message}`);
  return { client, id: data.user.id };
}

describe.skipIf(!enabled)("Supabase API: component submissions", () => {
  let alice: Awaited<ReturnType<typeof login>>;
  let bob: Awaited<ReturnType<typeof login>>;
  let mod: Awaited<ReturnType<typeof login>>;
  const anon = enabled ? mk() : (null as unknown as SupabaseClient);
  let categoryId = "";
  let submissionId = "";

  beforeAll(async () => {
    alice = await login();
    bob = await login();
    mod = await login();
    await sql(`insert into public.user_roles (user_id, role) values ('${mod.id}', 'moderator')`);
    categoryId = (await anon.from("component_categories").select("id").eq("slug", "motors").single()).data!.id;
  });

  afterAll(async () => {
    for (const u of [alice, bob, mod]) await u?.client.auth.signOut();
    await deleteTestUsers(TAG);
  });

  it("public catalog shows only approved, sourced parts", async () => {
    const { data, error } = await anon.from("components").select("id, status, source_url, is_demo").limit(500);
    expect(error).toBeNull();
    expect((data ?? []).length).toBeGreaterThan(0);
    expect((data ?? []).every((c) => c.status === "approved")).toBe(true);
    const fields = await anon.from("components").select("source_url").eq("verified", true).limit(500);
    expect((fields.data ?? []).every((c) => typeof c.source_url === "string" && c.source_url.startsWith("https://"))).toBe(true);
  });

  it("a user submission is pending and stripped of catalog flags", async () => {
    const ins = await alice.client
      .from("components")
      .insert({
        category_id: categoryId,
        name: "API silnik testowy",
        manufacturer: "Test",
        source_url: "https://example.com/silnik",
        specs: { kv: 1950 },
        verified: true,
        is_demo: true,
        price_pln: 1,
      })
      .select("id, status, verified, is_demo, price_pln, created_by")
      .single();
    expect(ins.error).toBeNull();
    expect(ins.data).toMatchObject({ status: "pending", verified: false, is_demo: false, price_pln: null, created_by: alice.id });
    submissionId = ins.data!.id;
  });

  it("status and review fields cannot be set by the client", async () => {
    const withStatus = await alice.client
      .from("components")
      .insert({ category_id: categoryId, name: "X", manufacturer: "Y", source_url: "https://example.com/x", status: "approved" } as never);
    expect(withStatus.error?.code).toBe("42501");
    const upd = await alice.client.from("components").update({ name: "Zmiana" } as never).eq("id", submissionId).select("id");
    expect(upd.data ?? []).toHaveLength(0);
  });

  it("submission needs an https source", async () => {
    const none = await alice.client.from("components").insert({ category_id: categoryId, name: "Bez źródła", manufacturer: "Y" });
    expect(none.error?.code).toBe("42501");
    const http = await alice.client.from("components").insert({ category_id: categoryId, name: "HTTP", manufacturer: "Y", source_url: "http://example.com" });
    expect(http.error?.code).toBe("23514");
  });

  it("pending submission is visible only to its author and staff", async () => {
    expect((await anon.from("components").select("id").eq("id", submissionId)).data).toHaveLength(0);
    expect((await bob.client.from("components").select("id").eq("id", submissionId)).data).toHaveLength(0);
    expect((await alice.client.from("components").select("id").eq("id", submissionId)).data).toHaveLength(1);
    expect((await mod.client.from("components").select("id").eq("id", submissionId)).data).toHaveLength(1);
  });

  it("only staff with MFA can review; others are refused", async () => {
    for (const client of [alice.client, bob.client, mod.client, anon]) {
      const r = await client.rpc("mod_review_component", { p_id: submissionId, p_approve: true });
      expect(r.error?.code).toBe("42501");
    }
    const [row] = await sql<{ status: string }>(`select status from public.components where id = '${submissionId}'`);
    expect(row?.status).toBe("pending");
  });

  it("pending parts cannot be reviewed or used in builds", async () => {
    const review = await bob.client.from("component_reviews").insert({ component_id: submissionId, rating: 5 });
    expect(review.error).not.toBeNull();
    const build = await alice.client
      .from("builds")
      .insert({ name: "API build", category: "5inch", purpose: "freestyle", video_system: "analog", control_system: "elrs" })
      .select("id")
      .single();
    expect(build.error).toBeNull();
    const part = await alice.client.from("build_components").insert({ build_id: build.data!.id, slot: "motors", component_id: submissionId, quantity: 4 });
    expect(part.error?.code).toBe("42501");
  });

  it("photos: only into own pending submission; catalog images cannot be changed", async () => {
    const webp = Uint8Array.from(atob("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA"), (c) => c.charCodeAt(0));
    const [catalog] = await sql<{ id: string }>(`select id from public.components where status = 'approved' and verified limit 1`);
    const intoCatalog = await alice.client.storage.from("component-media").upload(`${alice.id}/${catalog!.id}/x.webp`, webp, { contentType: "image/webp" });
    expect(intoCatalog.error).not.toBeNull();
    const setCatalog = await alice.client.rpc("set_component_image", { p_id: catalog!.id, p_path: null as unknown as string });
    expect(setCatalog.error?.code).toBe("42501");

    const path = `${alice.id}/${submissionId}/1.webp`;
    const own = await alice.client.storage.from("component-media").upload(path, webp, { contentType: "image/webp" });
    expect(own.error).toBeNull();
    const byBob = await bob.client.rpc("set_component_image", { p_id: submissionId, p_path: path });
    expect(byBob.error?.code).toBe("42501");
    const external = await alice.client.rpc("set_component_image", { p_id: submissionId, p_path: "https://example.com/x.webp" });
    expect(external.error?.code).toBe("22023");
    const set = await alice.client.rpc("set_component_image", { p_id: submissionId, p_path: path });
    expect(set.error).toBeNull();
    const direct = await alice.client.from("components").update({ image_path: "x" } as never).eq("id", submissionId);
    expect(direct.error?.code).toBe("42501");
    await alice.client.storage.from("component-media").remove([path]);
  });

  it("others cannot delete a submission; the author can", async () => {
    const byBob = await bob.client.from("components").delete().eq("id", submissionId).select("id");
    expect(byBob.data ?? []).toHaveLength(0);
    const byAlice = await alice.client.from("components").delete().eq("id", submissionId).select("id");
    expect(byAlice.data).toHaveLength(1);
  });
});
