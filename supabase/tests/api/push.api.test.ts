import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestUser, deleteTestUsers, managementAvailable, sql } from "../helpers/management";

/**
 * Powiadomienia na telefon przez bezpośrednie API: każdy widzi i usuwa tylko własne urządzenia,
 * a cała ścieżka (baza → pg_net → Edge Function → serwer push Google) działa. Adres urządzenia jest
 * zmyślony, więc Google odpowiada „nie ma takiego”, a funkcja usuwa wpis: to dowód, że żądanie doszło.
 */
const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const enabled = Boolean(url && anonKey && managementAvailable);
const TAG = "psh";

const mk = (): SupabaseClient => createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });
const b64url = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as ArrayBuffer).toString("base64url");

async function device() {
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  return {
    p_endpoint: `https://fcm.googleapis.com/fcm/send/fpvtest-${crypto.randomUUID()}`,
    p_p256dh: b64url(await crypto.subtle.exportKey("raw", pair.publicKey)),
    p_auth: b64url(crypto.getRandomValues(new Uint8Array(16))),
    p_locale: "pl",
  };
}

async function login() {
  const account = await createTestUser(TAG);
  const client = mk();
  const { data, error } = await client.auth.signInWithPassword({ email: account.email, password: account.password });
  if (error || !data.user) throw new Error(`signIn failed: ${error?.message}`);
  return { client, id: data.user.id };
}

const count = async (userId: string) =>
  (await sql<{ n: number }>(`select count(*)::int n from public.push_subscriptions where user_id = '${userId}'`))[0]!.n;

/** Wpis znika dopiero, gdy funkcja dostała odpowiedź serwera push. */
async function waitUntilForgotten(userId: string) {
  for (let i = 0; i < 25; i++) {
    if ((await count(userId)) === 0) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  const last = await sql(`select status_code, content, error_msg from net._http_response order by id desc limit 3`);
  throw new Error(`push did not reach the push server: ${JSON.stringify(last)}`);
}

describe.skipIf(!enabled)("Supabase API: push notifications", () => {
  let alice: Awaited<ReturnType<typeof login>>;
  let bob: Awaited<ReturnType<typeof login>>;

  beforeAll(async () => {
    [alice, bob] = await Promise.all([login(), login()]);
  });
  afterAll(async () => {
    for (const u of [alice, bob]) await u?.client.auth.signOut();
    await deleteTestUsers(TAG);
  });

  it("only the owner sees and removes a device; guests and foreign endpoints are refused", async () => {
    const d = await device();
    expect((await mk().rpc("save_push_subscription", d)).error).not.toBeNull();
    expect((await alice.client.rpc("save_push_subscription", { ...d, p_endpoint: "https://example.com/x" })).error?.code).toBe("23514");
    expect((await alice.client.rpc("save_push_subscription", d)).error).toBeNull();

    expect((await bob.client.from("push_subscriptions").select("id")).data).toEqual([]);
    await bob.client.from("push_subscriptions").delete().eq("endpoint", d.p_endpoint);
    expect(await count(alice.id)).toBe(1);
    const forged = await bob.client.from("push_subscriptions").insert({ user_id: alice.id, endpoint: d.p_endpoint, p256dh: d.p_p256dh, auth: d.p_auth });
    expect(forged.error?.code).toBe("42501");

    // To samo urządzenie po zalogowaniu kogoś innego należy już tylko do niego.
    expect((await bob.client.rpc("save_push_subscription", d)).error).toBeNull();
    expect(await count(alice.id)).toBe(0);
    await bob.client.from("push_subscriptions").delete().eq("endpoint", d.p_endpoint);
    expect(await count(bob.id)).toBe(0);
  });

  it("server-only functions and the net schema are closed to clients", async () => {
    expect((await alice.client.rpc("push_payload", { p_test_user: bob.id })).error?.code).toBe("42501");
    expect((await alice.client.rpc("push_forget", { p_ids: [] })).error?.code).toBe("42501");
    expect((await alice.client.schema("net" as never).from("_http_response").select("id")).error).not.toBeNull();
    const direct = await fetch(`${url}/functions/v1/push`, { method: "POST", body: JSON.stringify({ test_user: alice.id }) });
    expect(direct.status).toBe(403);
  });

  it("a test notification reaches the push server", async () => {
    expect((await alice.client.rpc("send_test_push")).data).toBe(false);
    expect((await alice.client.rpc("save_push_subscription", await device())).error).toBeNull();
    expect(await alice.client.rpc("send_test_push")).toMatchObject({ data: true, error: null });
    await waitUntilForgotten(alice.id);
  });

  it("a new follower triggers a push to the followed person", async () => {
    expect((await alice.client.rpc("save_push_subscription", await device())).error).toBeNull();
    expect((await bob.client.from("follows").insert({ follower_id: bob.id, followee_id: alice.id })).error).toBeNull();
    await waitUntilForgotten(alice.id);
  });
});
