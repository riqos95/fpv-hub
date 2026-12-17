import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestUser, deleteTestUsers, managementAvailable, sql } from "../helpers/management";

/**
 * Uwagi przez bezpośrednie API (klucz publiczny): wysłać może każdy, ale nikt poza staff z MFA
 * nie czyta uwag; klient nie ustawia autora ani statusu; obsługa tylko przez RPC (tu bez MFA = odmowa).
 * Pełną ścieżkę z MFA (aal2) i limity sprawdza pgTAP (10_feedback).
 */
const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const enabled = Boolean(url && anonKey && managementAvailable);
const TAG = "fdb";
const MARK = "E2E-API uwaga";

const mk = (): SupabaseClient => createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });

async function login() {
  const account = await createTestUser(TAG);
  const client = mk();
  const { data, error } = await client.auth.signInWithPassword({ email: account.email, password: account.password });
  if (error || !data.user) throw new Error(`signIn failed: ${error?.message}`);
  return { client, id: data.user.id };
}

describe.skipIf(!enabled)("Supabase API: feedback", () => {
  let alice: Awaited<ReturnType<typeof login>>;
  let mod: Awaited<ReturnType<typeof login>>;
  const anon = enabled ? mk() : (null as unknown as SupabaseClient);

  beforeAll(async () => {
    alice = await login();
    mod = await login();
    await sql(`insert into public.user_roles (user_id, role) values ('${mod.id}', 'moderator')`);
  });

  afterAll(async () => {
    await sql(`delete from public.feedback where body like '${MARK}%'`);
    for (const u of [alice, mod]) await u?.client.auth.signOut();
    await deleteTestUsers(TAG);
  });

  it("a guest can send feedback but cannot read any", async () => {
    const ins = await anon.from("feedback").insert({ kind: "idea", body: `${MARK} gość`, page_path: "/pl/quiz" });
    expect(ins.error).toBeNull();
    const read = await anon.from("feedback").select("id").limit(5);
    expect(read.error).not.toBeNull();
    const [row] = await sql<{ user_id: string | null; status: string }>(`select user_id, status from public.feedback where body = '${MARK} gość'`);
    expect(row).toEqual({ user_id: null, status: "new" });
  });

  it("a user cannot forge the author or status, nor read feedback", async () => {
    const forged = await alice.client.from("feedback").insert({ kind: "bug", body: `${MARK} podrobiona`, user_id: mod.id } as never);
    expect(forged.error?.code).toBe("42501");
    const status = await alice.client.from("feedback").insert({ kind: "bug", body: `${MARK} status`, status: "done" } as never);
    expect(status.error?.code).toBe("42501");

    const ok = await alice.client.from("feedback").insert({ kind: "bug", body: `${MARK} alicja` });
    expect(ok.error).toBeNull();
    const [row] = await sql<{ user_id: string }>(`select user_id from public.feedback where body = '${MARK} alicja'`);
    expect(row?.user_id).toBe(alice.id);

    const read = await alice.client.from("feedback").select("id");
    expect(read.data ?? []).toEqual([]);
  });

  it("external page paths and invalid kinds are rejected", async () => {
    const ext = await anon.from("feedback").insert({ kind: "bug", body: `${MARK} zewn`, page_path: "https://evil.example/" });
    expect(ext.error?.code).toBe("23514");
    const kind = await anon.from("feedback").insert({ kind: "spam", body: `${MARK} rodzaj` });
    expect(kind.error?.code).toBe("23514");
  });

  it("nobody edits or deletes feedback directly; staff without MFA cannot handle it", async () => {
    const [row] = await sql<{ id: string }>(`select id from public.feedback where body = '${MARK} alicja'`);
    const upd = await alice.client.from("feedback").update({ status: "done" } as never).eq("id", row!.id);
    expect(upd.error).not.toBeNull();
    const del = await alice.client.from("feedback").delete().eq("id", row!.id);
    expect(del.error).not.toBeNull();

    // Moderator bez MFA (aal1): brak odczytu i brak obsługi.
    const modRead = await mod.client.from("feedback").select("id");
    expect(modRead.data ?? []).toEqual([]);
    const rpc = await mod.client.rpc("mod_set_feedback_status", { p_id: row!.id, p_done: true });
    expect(rpc.error?.code).toBe("42501");
    const rpcDel = await mod.client.rpc("mod_delete_feedback", { p_id: row!.id });
    expect(rpcDel.error?.code).toBe("42501");
    const anonRpc = await anon.rpc("mod_set_feedback_status", { p_id: row!.id, p_done: true });
    expect(anonRpc.error).not.toBeNull();

    const [after] = await sql<{ status: string; n: number }>(
      `select status, (select count(*)::int from public.feedback where body = '${MARK} alicja') as n from public.feedback where id = '${row!.id}'`,
    );
    expect(after).toEqual({ status: "new", n: 1 });
  });
});
