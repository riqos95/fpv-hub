import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestComponent,
  createTestUser,
  deleteTestComponents,
  deleteTestUsers,
  managementAvailable,
  removeUserFiles,
  sql,
  type TestUser,
} from "../helpers/management";

/**
 * Buildy i baza komponentów przez bezpośrednie API (PostgREST + Storage) z kluczem publicznym.
 * Sprawdza RLS i triggery na prawdziwym projekcie: katalog tylko dla ownera z MFA, cudze buildy
 * nieedytowalne, szkice prywatne, liczniki i koszt liczone przez bazę, pliki tylko we własnym folderze.
 */
const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const enabled = Boolean(url && anonKey && managementAvailable);
const TAG = "bld";
const BUCKET = "build-media";

const mk = (): SupabaseClient => createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });

async function login(tag: string) {
  const account = await createTestUser(tag);
  const client = mk();
  const { data, error } = await client.auth.signInWithPassword({ email: account.email, password: account.password });
  if (error || !data.user) throw new Error(`signIn failed: ${error?.message}`);
  return { client, id: data.user.id, account };
}

const WEBP = Uint8Array.from(
  atob("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA"),
  (c) => c.charCodeAt(0),
);

describe.skipIf(!enabled)("Supabase API: builds & components security", () => {
  let alice: Awaited<ReturnType<typeof login>>;
  let bob: Awaited<ReturnType<typeof login>>;
  const anon = enabled ? mk() : (null as unknown as SupabaseClient);
  let buildId = "";
  let draftId = "";
  let componentId = "";
  let componentPrice = 0;

  beforeAll(async () => {
    alice = await login(TAG);
    bob = await login(TAG);
    // Część testowa z ceną (prawdziwy katalog nie ma cen i testy go nie zmieniają).
    await deleteTestComponents(TAG);
    componentPrice = 123.45;
    componentId = (await createTestComponent(TAG, { category: "frames", name: "rama api", pricePln: componentPrice })).id;
  });

  afterAll(async () => {
    const accounts: TestUser[] = [alice?.account, bob?.account].filter(Boolean);
    for (const a of accounts) await removeUserFiles(a, BUCKET);
    await alice?.client.auth.signOut();
    await bob?.client.auth.signOut();
    await deleteTestUsers(TAG);
    await deleteTestComponents(TAG);
  });

  it("catalog is public to read and closed to writes for regular users", async () => {
    const cats = await anon.from("component_categories").select("slug");
    expect((cats.data ?? []).length).toBeGreaterThanOrEqual(15);
    const comps = await anon.from("components").select("id").eq("id", componentId);
    expect(comps.data).toHaveLength(1);

    const ins = await alice.client.from("components").insert({ name: "Fake", manufacturer: "X", category_id: (await anon.from("component_categories").select("id").limit(1).single()).data!.id });
    expect(ins.error?.code).toBe("42501");
    const upd = await alice.client.from("components").update({ price_pln: 1 }).eq("id", componentId).select();
    expect(upd.data ?? []).toHaveLength(0);
    const cat = await alice.client.from("component_categories").insert({ slug: "hacked", name_pl: "X", name_en: "X" });
    expect(cat.error?.code).toBe("42501");
    const aff = await anon.from("affiliate_links").select("id, is_active");
    expect((aff.data ?? []).every((a) => a.is_active)).toBe(true);
  });

  it("author creates a build; cost is computed by the database; others cannot edit", async () => {
    const { data, error } = await alice.client
      .from("builds")
      .insert({ name: "API build", category: "5inch", purpose: "freestyle", video_system: "analog", control_system: "elrs", published_at: new Date().toISOString() })
      .select("id, author_id, is_demo")
      .single();
    expect(error).toBeNull();
    expect(data).toMatchObject({ author_id: alice.id, is_demo: false });
    buildId = data!.id;

    const parts = await alice.client.from("build_components").insert([
      { build_id: buildId, slot: "frame", component_id: componentId, quantity: 1, position: 0 },
      { build_id: buildId, slot: "fc", custom_name: "Własny FC", price_pln: 100, quantity: 2, position: 1 },
    ]);
    expect(parts.error).toBeNull();
    const cost = await anon.from("builds").select("est_cost_pln").eq("id", buildId).single();
    expect(Number(cost.data?.est_cost_pln)).toBeCloseTo(componentPrice + 200, 2);

    // Cudzy build: brak zmian i brak dopisywania części.
    const upd = await bob.client.from("builds").update({ name: "hacked" }).eq("id", buildId).select();
    expect(upd.data ?? []).toHaveLength(0);
    const part = await bob.client.from("build_components").insert({ build_id: buildId, slot: "other", custom_name: "x", quantity: 1, position: 2 });
    expect(part.error).not.toBeNull();
    const del = await bob.client.from("builds").delete().eq("id", buildId).select();
    expect(del.data ?? []).toHaveLength(0);

    // Pola liczone przez bazę i flaga demo są niedostępne dla użytkownika.
    const counters = await alice.client.from("builds").update({ rating_avg: 5, copy_count: 99 } as never).eq("id", buildId);
    expect(counters.error).not.toBeNull();
    const demo = await alice.client.from("builds").insert({ name: "demo", category: "5inch", purpose: "freestyle", video_system: "analog", control_system: "elrs", is_demo: true } as never);
    expect(demo.error?.code).toBe("42501");
    const spoof = await bob.client.from("builds").insert({ name: "as alice", author_id: alice.id, category: "5inch", purpose: "freestyle", video_system: "analog", control_system: "elrs" } as never);
    expect(spoof.error).not.toBeNull();
  });

  it("drafts are private; photos only into own build folder", async () => {
    const { data } = await alice.client
      .from("builds")
      .insert({ name: "API draft", category: "whoop", purpose: "indoor", video_system: "analog", control_system: "elrs" })
      .select("id")
      .single();
    draftId = data!.id;
    expect((await anon.from("builds").select("id").eq("id", draftId)).data).toHaveLength(0);
    expect((await bob.client.from("builds").select("id").eq("id", draftId)).data).toHaveLength(0);
    expect((await alice.client.from("builds").select("id").eq("id", draftId)).data).toHaveLength(1);

    const own = await alice.client.storage.from(BUCKET).upload(`${alice.id}/${buildId}/a.webp`, WEBP, { contentType: "image/webp" });
    expect(own.error).toBeNull();
    const foreign = await bob.client.storage.from(BUCKET).upload(`${alice.id}/${buildId}/b.webp`, WEBP, { contentType: "image/webp" });
    expect(foreign.error).not.toBeNull();
    const notOwnBuild = await bob.client.storage.from(BUCKET).upload(`${bob.id}/${buildId}/c.webp`, WEBP, { contentType: "image/webp" });
    expect(notOwnBuild.error).not.toBeNull();
    const png = await alice.client.storage.from(BUCKET).upload(`${alice.id}/${buildId}/d.png`, WEBP, { contentType: "image/png" });
    expect(png.error).not.toBeNull();

    const media = await alice.client.from("build_media").insert({ build_id: buildId, path: `${alice.id}/${buildId}/a.webp`, position: 0 });
    expect(media.error).toBeNull();
    const missing = await alice.client.from("build_media").insert({ build_id: buildId, path: `${alice.id}/${buildId}/nope.webp`, position: 1 });
    expect(missing.error).not.toBeNull();
  });

  it("ratings: not own, not drafts; average and notification maintained by the database", async () => {
    const own = await alice.client.from("build_ratings").insert({ build_id: buildId, rating: 5 });
    expect(own.error).not.toBeNull();
    const draft = await bob.client.from("build_ratings").insert({ build_id: draftId, rating: 5 });
    expect(draft.error).not.toBeNull();
    const bad = await bob.client.from("build_ratings").insert({ build_id: buildId, rating: 6 });
    expect(bad.error).not.toBeNull();
    const ok = await bob.client.from("build_ratings").insert({ build_id: buildId, rating: 4 });
    expect(ok.error).toBeNull();
    const b = await anon.from("builds").select("rating_avg, rating_count").eq("id", buildId).single();
    expect(b.data).toMatchObject({ rating_count: 1 });
    expect(Number(b.data?.rating_avg)).toBe(4);
    const notif = await alice.client.from("notifications").select("type, build_id").eq("build_id", buildId);
    expect(notif.data?.some((n) => n.type === "rating")).toBe(true);
    // Kto jak ocenił, wie tylko oceniający (publiczna jest średnia).
    const others = await alice.client.from("build_ratings").select("rating").eq("build_id", buildId);
    expect(others.data ?? []).toHaveLength(0);
    expect((await anon.from("build_ratings").select("rating").eq("build_id", buildId)).data ?? []).toHaveLength(0);
    expect((await bob.client.from("build_ratings").select("rating").eq("build_id", buildId)).data).toHaveLength(1);
  });

  it("comments on builds, bookmarks, copy and reports", async () => {
    const c = await bob.client.from("comments").insert({ build_id: buildId, body: "API komentarz" }).select("id").single();
    expect(c.error).toBeNull();
    const both = await bob.client.from("comments").insert({ build_id: buildId, post_id: buildId, body: "x" } as never);
    expect(both.error).not.toBeNull();
    const onDraft = await bob.client.from("comments").insert({ build_id: draftId, body: "x" });
    expect(onDraft.error).not.toBeNull();
    expect((await anon.from("builds").select("comment_count").eq("id", buildId).single()).data?.comment_count).toBe(1);

    const bm = await bob.client.from("bookmarks").insert({ build_id: buildId });
    expect(bm.error).toBeNull();
    expect((await alice.client.from("bookmarks").select("id").eq("build_id", buildId)).data ?? []).toHaveLength(0);

    const copy = await bob.client.rpc("copy_build", { p_build: buildId });
    expect(copy.error).toBeNull();
    const copied = await bob.client.from("builds").select("author_id, published_at, copied_from").eq("id", copy.data as string).single();
    expect(copied.data).toMatchObject({ author_id: bob.id, published_at: null, copied_from: buildId });
    const copyDraft = await bob.client.rpc("copy_build", { p_build: draftId });
    expect(copyDraft.error).not.toBeNull();

    const rep = await bob.client.from("reports").insert({ target_type: "build", build_id: buildId, reason: "spam" });
    expect(rep.error).toBeNull();
    const ownRep = await alice.client.from("reports").insert({ target_type: "build", build_id: buildId, reason: "spam" });
    expect(ownRep.error).not.toBeNull();
    const hide = await bob.client.rpc("mod_set_build_hidden", { p_build: buildId, p_hidden: true, p_reason: "x" });
    expect(hide.error).not.toBeNull();
  });

  it("component reviews: one per user, counters maintained, only own editable", async () => {
    const r = await bob.client.from("component_reviews").insert({ component_id: componentId, rating: 5, body: "API opinia" }).select("id").single();
    expect(r.error).toBeNull();
    const dup = await bob.client.from("component_reviews").insert({ component_id: componentId, rating: 3 });
    expect(dup.error).not.toBeNull();
    const comp = await anon.from("components").select("review_count, rating_avg").eq("id", componentId).single();
    expect(comp.data?.review_count).toBeGreaterThanOrEqual(1);
    const foreign = await alice.client.from("component_reviews").update({ rating: 1 }).eq("id", r.data!.id).select();
    expect(foreign.data ?? []).toHaveLength(0);
    const del = await bob.client.from("component_reviews").delete().eq("id", r.data!.id).select();
    expect(del.data).toHaveLength(1);
  });

  it("author deletes the build; parts and media rows go with it", async () => {
    await alice.client.storage.from(BUCKET).remove([`${alice.id}/${buildId}/a.webp`]);
    const del = await alice.client.from("builds").delete().in("id", [buildId, draftId]).select("id");
    expect(del.data).toHaveLength(2);
    const [left] = await sql<{ parts: number; media: number }>(
      `select (select count(*)::int from build_components where build_id = '${buildId}') as parts,
              (select count(*)::int from build_media where build_id = '${buildId}') as media`,
    );
    expect(left).toEqual({ parts: 0, media: 0 });
  });
});
