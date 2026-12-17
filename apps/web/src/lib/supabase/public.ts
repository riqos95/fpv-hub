import "server-only";
import type { Database } from "@fpv/db";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";

/**
 * Klient bez sesji (rola anon) do publicznych danych na stronach generowanych statycznie
 * (np. dashboard z odświeżaniem co minutę). Widzi tylko to, co RLS udostępnia wszystkim.
 */
export function createPublicClient() {
  const env = getSupabaseEnv();
  if (!env) return null;
  return createSupabaseClient<Database>(env.url, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
