import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestUser, deleteTestUsers, managementAvailable, sql } from "../helpers/management";

/**
 * Panel admina przez bezpośrednie API (PostgREST + Storage) z kluczem publicznym: operacje moderacji
 * i dane panelu są niedostępne dla anonima, zwykłego użytkownika i staff bez MFA (aal1),
 * niezależnie od interfejsu. Ścieżki z MFA (aal2) sprawdzają pgTAP i testy e2e.
 */
const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const enabled = Boolean(url && anonKey && managementAvailable);
const TAG = "admapi";

const mk = (): SupabaseClient => createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });

async function login(tag: string) {
  const account = await createTestUser(tag);
  const client = mk();
  const { data, error } = await client.auth.signInWithPassword({ email: account.email, password: account.password });
  if (error || !data.user) throw new Error(`signIn failed: ${error?.message}`);
  return { client, id: data.user.id, account };
}

describe.skipIf(!enabled)("Supabase API: admin panel security", () => {
  let alice: Awaited<ReturnType<typeof login>>;
  let bob: Awaited<ReturnType<typeof login>>;
  let mod: Awaited<ReturnType<typeof login>>;
  const anon = enabled ? mk() : (null as unknown as SupabaseClient);
  let postId = "";

  beforeAll(async () => {
    alice = await login(TAG);
    bob = await login(TAG);
    mod = await login(TAG);
    await sql(`insert into public.user_roles (user_id, role) values ('${mod.id}', 'moderator')`);
    const [row] = await sql<{ id: string }>(
      `insert into public.posts (author_id, category, body, published_at) values ('${alice.id}', 'flight', 'API admin test', now()) returning id`,
    );
    postId = row!.id;
    await sql(`insert into public.reports (reporter_id, target_type, post_id, reason) values ('${bob.id}', 'post', '${postId}', 'spam')`);
  });

  afterAll(async () => {
    for (const c of [alice, bob, mod]) await c?.client.auth.signOut();
    await sql(`delete from public.news_items where title like 'API hack%'`);
    await deleteTestUsers(TAG);
  });

  it("moderation RPCs are refused for anon, regular users and staff without MFA", async () => {
    for (const [who, client] of [
      ["anon", anon],
      ["user", alice.client],
      ["moderator aal1", mod.client],
    ] as const) {
      const calls = [
        client.rpc("mod_delete_content", { p_type: "post", p_id: postId, p_reason: "test test" }),
        client.rpc("mod_reset_profile", { p_user: bob.id, p_reason: "test test" }),
        client.rpc("admin_overview"),
        client.rpc("mod_set_post_hidden", { p_post: postId, p_hidden: true, p_reason: "x" }),
        client.rpc("admin_ban_user", { p_target: bob.id, p_reason: "test test" }),
        client.rpc("admin_set_role", { p_target: bob.id, p_role: "moderator" }),
      ];
      for (const res of await Promise.all(calls)) {
        // anon nie ma nawet uprawnienia EXECUTE (42501); zalogowani dostają odmowę z funkcji (42501).
        expect(res.error?.code, who).toBe("42501");
      }
    }
    const [state] = await sql<{ exists: boolean; hidden: string | null; banned: boolean }>(
      `select true as exists, (select hidden_at::text from public.posts where id = '${postId}') as hidden,
              exists (select 1 from public.account_bans where user_id = '${bob.id}') as banned
       from public.posts where id = '${postId}'`,
    );
    expect(state).toEqual({ exists: true, hidden: null, banned: false });
  });

  it("reports, bans, roles and the audit log are not readable by regular users", async () => {
    const reports = await alice.client.from("reports").select("id");
    expect(reports.data).toEqual([]);
    const ownReport = await bob.client.from("reports").select("id, status");
    expect(ownReport.data).toHaveLength(1);
    expect((await alice.client.from("account_bans").select("user_id").neq("user_id", alice.id)).data).toEqual([]);
    expect((await alice.client.from("user_roles").select("user_id").neq("user_id", alice.id)).data).toEqual([]);
    expect((await alice.client.from("admin_audit_log").select("id").limit(1)).data).toEqual([]);
    // Moderator bez MFA też nie czyta audit logu (tylko owner z MFA).
    expect((await mod.client.from("admin_audit_log").select("id").limit(1)).data).toEqual([]);
  });

  it("news: only staff with MFA can write; drafts are invisible to the public", async () => {
    const row = { title: "API hack news", body: "treść", published_at: new Date().toISOString() };
    expect((await anon.from("news_items").insert(row)).error?.code).toBe("42501");
    expect((await alice.client.from("news_items").insert(row)).error?.code).toBe("42501");
    expect((await mod.client.from("news_items").insert(row)).error?.code).toBe("42501");
    await sql(`insert into public.news_items (author_id, title, body) values ('${mod.id}', 'API hack draft', 'szkic')`);
    expect((await anon.from("news_items").select("id").eq("title", "API hack draft")).data).toEqual([]);
    expect((await alice.client.from("news_items").select("id").eq("title", "API hack draft")).data).toEqual([]);
    // Zwykły użytkownik nie usunie ani nie zmieni wpisu (RLS: 0 wierszy).
    const del = await alice.client.from("news_items").delete().eq("title", "API hack draft").select("id");
    expect(del.data ?? []).toEqual([]);
  });

  it("notifications of type 'removed' cannot be forged and files of others cannot be removed", async () => {
    const forged = await alice.client.from("notifications").insert({ recipient_id: bob.id, type: "removed", detail: "post" });
    expect(forged.error?.code).toBe("42501");
    // Usunięcie cudzego pliku przez Storage API bez MFA: nic nie znika (RLS filtruje obiekty).
    // Plik testowy alice (szkic posta), nigdy prawdziwe pliki użytkowników.
    const draft = await alice.client.from("posts").insert({ category: "flight", body: "API szkic" }).select("id").single();
    expect(draft.error).toBeNull();
    const path = `${alice.id}/${draft.data!.id}/a.webp`;
    const up = await alice.client.storage.from("post-media").upload(path, new Blob([new Uint8Array([82, 73, 70, 70])], { type: "image/webp" }));
    expect(up.error).toBeNull();
    for (const client of [bob.client, mod.client]) {
      const removed = await client.storage.from("post-media").remove([path]);
      expect(removed.data ?? []).toEqual([]);
    }
    expect(await sql(`select 1 from storage.objects where bucket_id = 'post-media' and name = '${path}'`)).toHaveLength(1);
    expect((await alice.client.storage.from("post-media").remove([path])).data).toHaveLength(1);
  });
});
