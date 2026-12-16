import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Testy bezpośrednich zapytań do API Supabase (PostgREST/RPC/Storage) z kluczem anon,
 * z pominięciem UI. Uruchamiać WYŁĄCZNIE na projekcie testowym:
 *   SUPABASE_TEST_URL=... SUPABASE_TEST_ANON_KEY=... pnpm test:api
 * Projekt testowy musi mieć wyłączone potwierdzanie e-mail (signUp zwraca sesję).
 */
const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const enabled = Boolean(url && anonKey);

type Client = SupabaseClient;
const mk = (): Client => createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });

async function signUp(tag: string) {
  const client = mk();
  const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}`;
  const { data, error } = await client.auth.signUp({
    email: `api-${tag}-${id}@example.com`,
    password: `Api${id}pass9`,
    options: { data: { username: `api_${tag}_${id}`.slice(0, 24) } },
  });
  if (error || !data.session || !data.user) throw new Error(`signUp failed: ${error?.message ?? "no session (email confirmation on?)"}`);
  return { client, user: data.user };
}

describe.skipIf(!enabled)("Supabase API: RLS and admin operations", () => {
  let alice: Awaited<ReturnType<typeof signUp>>;
  let bob: Awaited<ReturnType<typeof signUp>>;
  const anon = enabled ? mk() : (null as unknown as Client);

  beforeAll(async () => {
    alice = await signUp("a");
    bob = await signUp("b");
  });
  afterAll(async () => {
    await alice?.client.auth.signOut();
    await bob?.client.auth.signOut();
  });

  it("profiles are public and created on sign-up", async () => {
    const { data, error } = await anon.from("profiles").select("id, username").eq("id", alice.user.id).single();
    expect(error).toBeNull();
    expect(data?.username).toMatch(/^api_a_/);
  });

  it("user cannot update or delete someone else's profile", async () => {
    const upd = await alice.client.from("profiles").update({ bio: "hacked" }).eq("id", bob.user.id).select();
    expect(upd.data ?? []).toHaveLength(0);
    const del = await alice.client.from("profiles").delete().eq("id", bob.user.id).select();
    expect(del.error?.code ?? "42501").toBe("42501");
    const { data } = await anon.from("profiles").select("bio").eq("id", bob.user.id).single();
    expect(data?.bio).not.toBe("hacked");
  });

  it("user can update own profile but not its id", async () => {
    const ok = await alice.client.from("profiles").update({ bio: "freestyle" }).eq("id", alice.user.id).select("bio");
    expect(ok.data?.[0]?.bio).toBe("freestyle");
    const bad = await alice.client.from("profiles").update({ id: bob.user.id } as never).eq("id", alice.user.id);
    expect(bad.error).not.toBeNull();
  });

  it("user cannot grant themselves a role or read others' roles", async () => {
    for (const role of ["owner", "moderator"]) {
      const res = await alice.client.from("user_roles").insert({ user_id: alice.user.id, role } as never);
      expect(res.error).not.toBeNull();
    }
    const upd = await alice.client.from("user_roles").update({ role: "owner" } as never).neq("role", "x").select();
    expect(upd.error !== null || (upd.data ?? []).length === 0).toBe(true);
    const read = await alice.client.from("user_roles").select("*");
    expect(read.data ?? []).toHaveLength(0);
  });

  it("anonymous and regular users cannot read or write the audit log", async () => {
    for (const c of [anon, alice.client]) {
      const read = await c.from("admin_audit_log").select("*");
      expect(read.data ?? []).toHaveLength(0);
      const write = await c.from("admin_audit_log").insert({ action: "forged" } as never);
      expect(write.error).not.toBeNull();
    }
  });

  it("admin RPCs are refused for regular users and anonymous callers", async () => {
    const calls = [
      () => alice.client.rpc("admin_set_role", { p_target: alice.user.id, p_role: "moderator" }),
      () => alice.client.rpc("admin_ban_user", { p_target: bob.user.id, p_reason: "spam spam" }),
      () => alice.client.rpc("admin_unban_user", { p_target: bob.user.id }),
      () => alice.client.rpc("bootstrap_owner", { p_user: alice.user.id }),
      () => alice.client.rpc("recover_owner", { p_new_owner: alice.user.id }),
      () => anon.rpc("admin_set_role", { p_target: alice.user.id, p_role: "moderator" }),
      () => anon.rpc("bootstrap_owner", { p_user: alice.user.id }),
    ];
    for (const call of calls) {
      const { error } = await call();
      expect(error, "admin RPC must fail").not.toBeNull();
    }
  });

  it("private helper schema is not exposed through the API", async () => {
    const res = await alice.client.schema("private" as never).rpc("is_owner" as never);
    expect(res.error).not.toBeNull();
  });

  it("storage: user can upload only into own avatar folder", async () => {
    const png = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" });
    const foreign = await alice.client.storage.from("avatars").upload(`${bob.user.id}/avatar-1.png`, png, { contentType: "image/png" });
    expect(foreign.error).not.toBeNull();
    const notImage = await alice.client.storage
      .from("avatars")
      .upload(`${alice.user.id}/x.html`, new Blob(["<script>alert(1)</script>"], { type: "text/html" }), { contentType: "text/html" });
    expect(notImage.error).not.toBeNull();
    const own = await alice.client.storage.from("avatars").upload(`${alice.user.id}/avatar-1.png`, png, { contentType: "image/png" });
    expect(own.error).toBeNull();
    await alice.client.storage.from("avatars").remove([`${alice.user.id}/avatar-1.png`]);
  });
});
