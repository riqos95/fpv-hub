"use client";

import type { Database } from "@fpv/db";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";

let client: SupabaseClient<Database> | null = null;

/** Klient przeglądarkowy (singleton). Zwraca null, gdy Supabase nie jest skonfigurowany. */
export function getBrowserClient(): SupabaseClient<Database> | null {
  const env = getSupabaseEnv();
  if (!env) return null;
  client ??= createBrowserClient<Database>(env.url, env.anonKey);
  return client;
}
