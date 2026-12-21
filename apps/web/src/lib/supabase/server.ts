import "server-only";
import type { Database } from "@fpv/db";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { getSupabaseEnv } from "./env";

/** Klient Supabase dla Server Components / Server Actions / Route Handlers (sesja z cookies). */
export async function createClient() {
  const env = getSupabaseEnv();
  if (!env) return null;
  const cookieStore = await cookies();
  return createServerClient<Database>(env.url, env.anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Wywołanie z Server Component: odświeżanie sesji robi proxy.
        }
      },
    },
  });
}

/**
 * Zalogowany użytkownik zweryfikowany przez serwer Auth (nie tylko odczyt cookie).
 * `cache`: layout i strona w jednym renderze pytają serwer Auth tylko raz.
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  if (!supabase) return { supabase: null, user: null } as const;
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user } as const;
});
