"use client";

import type { Database } from "@fpv/db";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";

let client: SupabaseClient<Database> | null = null;

/**
 * Projekt wstrzymany po limicie odpowiada 402. Biblioteka uznałaby to za nieważną sesję i wylogowała;
 * 503 traktuje jako przejściową awarię, więc po powrocie bazy każdy jest dalej zalogowany.
 */
const keepSession: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  return res.status === 402 ? new Response(res.body, { status: 503, headers: res.headers }) : res;
};

/** Klient przeglądarkowy (singleton). Zwraca null, gdy Supabase nie jest skonfigurowany. */
export function getBrowserClient(): SupabaseClient<Database> | null {
  const env = getSupabaseEnv();
  if (!env) return null;
  client ??= createBrowserClient<Database>(env.url, env.anonKey, { global: { fetch: keepSession } });
  return client;
}
