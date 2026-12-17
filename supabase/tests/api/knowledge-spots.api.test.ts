import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestUser, deleteTestUsers, managementAvailable, removeUserFiles, sql, type TestUser } from "../helpers/management";

/**
 * Baza wiedzy i miejscówki przez bezpośrednie API (PostgREST + Storage) z kluczem publicznym:
 * artykuły tylko dla redakcji z MFA, szkice niewidoczne, dokładna lokalizacja miejscówki
 * niedostępna dla nikogo poza autorem (także przez API), pozycja publiczna liczona przez bazę.
 */
const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const enabled = Boolean(url && anonKey && managementAvailable);
const TAG = "kbs";

const mk = (): SupabaseClient => createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });

async function login(tag: string) {
  const account = await createTestUser(tag);
  const client = mk();
  const { data, error } = await client.auth.signInWithPassword({ email: account.email, password: account.password });
  if (error || !data.user) throw new Error(`signIn failed: ${error?.message}`);
  return { client, id: data.user.id, account };
}

const JPG = Uint8Array.from(
  atob("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q=="),
  (c) => c.charCodeAt(0),
);

describe.skipIf(!enabled)("Supabase API: knowledge base & spots security", () => {
  let alice: Awaited<ReturnType<typeof login>>;
  let bob: Awaited<ReturnType<typeof login>>;
  let mod: Awaited<ReturnType<typeof login>>;
  const anon = enabled ? mk() : (null as unknown as SupabaseClient);
  let spotId = "";
  let categoryId = "";

  beforeAll(async () => {
    alice = await login(TAG);
    bob = await login(TAG);
    mod = await login(TAG);
    await sql(`insert into public.user_roles (user_id, role) values ('${mod.id}', 'moderator')`);
    const c = await anon.from("article_categories").select("id").eq("slug", "basics").single();
    categoryId = c.data!.id;
  });

  afterAll(async () => {
    const accounts: TestUser[] = [alice?.account, bob?.account].filter(Boolean);
    for (const a of accounts) await removeUserFiles(a, "spot-media");
    for (const c of [alice, bob, mod]) await c?.client.auth.signOut();
    await deleteTestUsers(TAG);
  });

  it("articles: public reads published skeletons; nobody without staff role + MFA can write", async () => {
    const list = await anon.from("articles").select("slug, is_demo").eq("is_demo", true);
    expect((list.data ?? []).length).toBeGreaterThanOrEqual(14);
    const row = { slug: `api-test-${Date.now()}`, category_id: categoryId, title: "API test", body: "x" };
    expect((await anon.from("articles").insert(row)).error?.code).toBe("42501");
    expect((await alice.client.from("articles").insert(row)).error?.code).toBe("42501");
    // Moderator bez MFA (sesja aal1) też nie.
    expect((await mod.client.from("articles").insert(row)).error?.code).toBe("42501");
    const upd = await mod.client.from("articles").update({ title: "Hack" }).eq("is_demo", true).select("id");
    expect(upd.data ?? []).toHaveLength(0);
    const del = await alice.client.from("articles").delete().eq("is_demo", true).select("id");
    expect(del.data ?? []).toHaveLength(0);
  });

  it("articles: drafts are invisible to the public and article images need staff + MFA", async () => {
    const id = crypto.randomUUID();
    await sql(`insert into public.articles (id, slug, category_id, title, body, is_demo, author_id) values ('${id}', 'api-draft-${Date.now()}', '${categoryId}', 'Szkic', 'x', true, null)`);
    try {
      expect((await anon.from("articles").select("id").eq("id", id)).data).toHaveLength(0);
      expect((await alice.client.from("articles").select("id").eq("id", id)).data).toHaveLength(0);
      // Moderator widzi szkice (do przeglądu), ale bez MFA nie edytuje.
      expect((await mod.client.from("articles").select("id").eq("id", id)).data).toHaveLength(1);
    } finally {
      await sql(`delete from public.articles where id = '${id}'`);
    }
    const up = await mod.client.storage.from("article-media").upload(`${mod.id}/x.jpg`, JPG, { contentType: "image/jpeg" });
    expect(up.error).not.toBeNull();
    const up2 = await alice.client.storage.from("article-media").upload(`${alice.id}/x.jpg`, JPG, { contentType: "image/jpeg" });
    expect(up2.error).not.toBeNull();
  });

  it("spots: exact location is private to the author; public position is rounded by the database", async () => {
    const ins = await alice.client
      .from("spots")
      .insert({ name: "API łąka", terrain: "field", access: "unknown", public_lat: 1 } as never)
      .select("id");
    expect(ins.error?.code).toBe("42501"); // pozycji publicznej nie da się ustawić
    const ok = await alice.client.from("spots").insert({ name: "API łąka", terrain: "field" }).select("id, hide_exact").single();
    expect(ok.error).toBeNull();
    expect(ok.data!.hide_exact).toBe(true);
    spotId = ok.data!.id;
    expect((await alice.client.from("spot_locations").insert({ spot_id: spotId, lat: 50.061947, lng: 19.936856 })).error).toBeNull();

    const pub = await anon.from("spots").select("public_lat, public_lng").eq("id", spotId).single();
    expect([Number(pub.data!.public_lat), Number(pub.data!.public_lng)]).toEqual([50.06, 19.95]);

    expect((await anon.from("spot_locations").select("lat").eq("spot_id", spotId)).error?.code).toBe("42501");
    expect((await bob.client.from("spot_locations").select("lat").eq("spot_id", spotId)).data).toHaveLength(0);
    expect((await mod.client.from("spot_locations").select("lat").eq("spot_id", spotId)).data).toHaveLength(0);
    // Nawet przez osadzenie relacji z tabeli publicznej.
    const embed = await bob.client.from("spots").select("id, spot_locations(lat, lng)").eq("id", spotId).single();
    expect(embed.data?.spot_locations ?? null).toBeNull();
    const own = await alice.client.from("spot_locations").select("lat").eq("spot_id", spotId).single();
    expect(Number(own.data!.lat)).toBe(50.061947);

    // Cudza miejscówka: brak edycji lokalizacji i danych.
    const moved = await bob.client.from("spot_locations").update({ lat: 10 }).eq("spot_id", spotId).select();
    expect(moved.data ?? []).toHaveLength(0);
    const renamed = await bob.client.from("spots").update({ name: "Przejęta" }).eq("id", spotId).select();
    expect(renamed.data ?? []).toHaveLength(0);
    const hijack = await bob.client.from("spot_locations").insert({ spot_id: spotId, lat: 1, lng: 1 });
    expect(hijack.error).not.toBeNull();
  });

  it("spots: ratings are private, aggregates computed, own spot cannot be rated, photos only in own folder", async () => {
    expect((await alice.client.from("spot_ratings").insert({ spot_id: spotId, rating: 5 })).error?.code).toBe("42501");
    expect((await bob.client.from("spot_ratings").insert({ spot_id: spotId, rating: 3 })).error).toBeNull();
    expect((await anon.from("spot_ratings").select("rating")).error?.code).toBe("42501");
    expect((await alice.client.from("spot_ratings").select("rating").eq("spot_id", spotId)).data).toHaveLength(0);
    const s = await anon.from("spots").select("rating_avg, rating_count").eq("id", spotId).single();
    expect([Number(s.data!.rating_avg), s.data!.rating_count]).toEqual([3, 1]);

    const foreign = await bob.client.storage.from("spot-media").upload(`${bob.id}/${spotId}/x.jpg`, JPG, { contentType: "image/jpeg" });
    expect(foreign.error).not.toBeNull();
    const path = `${alice.id}/${spotId}/a.jpg`;
    expect((await alice.client.storage.from("spot-media").upload(path, JPG, { contentType: "image/jpeg" })).error).toBeNull();
    expect((await bob.client.from("spot_media").insert({ spot_id: spotId, path })).error).not.toBeNull();
    expect((await alice.client.from("spot_media").insert({ spot_id: spotId, path })).error).toBeNull();
    const bad = await alice.client.from("spot_media").insert({ spot_id: spotId, path: `${alice.id}/${spotId}/missing.jpg`, position: 1 });
    expect(bad.error?.message).toContain("media file not found");
  });

  it("spots: users cannot moderate; reports go through for others' spots only", async () => {
    const hide = await bob.client.rpc("mod_set_spot_hidden", { p_spot: spotId, p_hidden: true, p_reason: "x" });
    expect(hide.error?.code).toBe("42501");
    const hideNoMfa = await mod.client.rpc("mod_set_spot_hidden", { p_spot: spotId, p_hidden: true, p_reason: "x" });
    expect(hideNoMfa.error).not.toBeNull();
    const selfHide = await alice.client.from("spots").update({ hidden_at: new Date().toISOString() } as never).eq("id", spotId);
    expect(selfHide.error?.code).toBe("42501");

    expect((await alice.client.from("reports").insert({ target_type: "spot", spot_id: spotId, reason: "other" })).error?.code).toBe("42501");
    expect((await bob.client.from("reports").insert({ target_type: "spot", spot_id: spotId, reason: "illegal" })).error).toBeNull();
  });
});
