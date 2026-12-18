import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestUser, deleteTestUsers, managementAvailable, sql } from "../helpers/management";

/**
 * Części z buildów przez bezpośrednie API (klucz publiczny): dodaje je tylko RPC add_build_component
 * (zalogowany, niezablokowany), klient nie ustawi from_build ani nie usunie części; gość nie doda nic.
 * Limity, MFA moderatora i usuwanie sprawdza pgTAP (11_build_parts_catalog).
 */
const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const enabled = Boolean(url && anonKey && managementAvailable);
const TAG = "bpapi";

const mk = (): SupabaseClient => createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });

describe.skipIf(!enabled)("Supabase API: parts from builds", () => {
  let client: SupabaseClient;
  let userId = "";
  const anon = enabled ? mk() : (null as unknown as SupabaseClient);
  const name = `API część ${Date.now()}`;

  beforeAll(async () => {
    const account = await createTestUser(TAG);
    client = mk();
    const { data, error } = await client.auth.signInWithPassword({ email: account.email, password: account.password });
    if (error || !data.user) throw new Error(`signIn failed: ${error?.message}`);
    userId = data.user.id;
  });
  afterAll(async () => {
    await client?.auth.signOut();
    await deleteTestUsers(TAG); // usuwa też części dodane przez konto testowe
  });

  it("a user adds a part once; the same name returns the same part", async () => {
    const first = await client.rpc("add_build_component", { p_slot: "vtx", p_manufacturer: "APItest", p_name: `APItest ${name}` });
    expect(first.error).toBeNull();
    const again = await client.rpc("add_build_component", { p_slot: "vtx", p_manufacturer: "apitest", p_name: name.toUpperCase() });
    expect(again.data).toBe(first.data);
    const [row] = await sql<{ name: string; status: string; from_build: boolean; verified: boolean; created_by: string }>(
      `select name, status, from_build, verified, created_by from public.components where id = '${first.data}'`,
    );
    expect(row).toEqual({ name, status: "approved", from_build: true, verified: false, created_by: userId });
    // Publiczna od razu.
    const pub = await anon.from("components").select("id, from_build").eq("id", first.data).single();
    expect(pub.data).toEqual({ id: first.data, from_build: true });
  });

  it("clients cannot set from_build, edit or delete parts directly", async () => {
    const [c] = await sql<{ id: string }>(`select id from public.components where name = '${name}'`);
    const forged = await client
      .from("components")
      .insert({ category_id: (await sql<{ id: string }>(`select id from public.component_categories where slug = 'vtx'`))[0]!.id, name: "Podróbka", manufacturer: "X", source_url: "https://example.com", from_build: true } as never);
    expect(forged.error?.code).toBe("42501");
    const upd = await client.from("components").update({ verified: true }).eq("id", c!.id).select("id");
    expect(upd.data ?? []).toEqual([]);
    const del = await client.from("components").delete().eq("id", c!.id).select("id");
    expect(del.data ?? []).toEqual([]);
    const mod = await client.rpc("mod_delete_build_component", { p_id: c!.id });
    expect(mod.error?.code).toBe("42501");
  });

  it("guests cannot add parts and bad input is rejected", async () => {
    const guest = await anon.rpc("add_build_component", { p_slot: "vtx", p_manufacturer: "X", p_name: "Y" });
    expect(guest.error).not.toBeNull();
    const empty = await client.rpc("add_build_component", { p_slot: "vtx", p_manufacturer: " ", p_name: "Y" });
    expect(empty.error?.code).toBe("22023");
    const slot = await client.rpc("add_build_component", { p_slot: "wings", p_manufacturer: "X", p_name: "Y" });
    expect(slot.error?.code).toBe("22023");
  });
});
