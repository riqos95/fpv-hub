import type { Database } from "@fpv/db";
import { createServerClient } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { getSupabaseEnv } from "./env";

/** Odświeża sesję Supabase (rotacja tokenów) i zapisuje cookies w odpowiedzi. */
export async function refreshSession(request: NextRequest, response: NextResponse) {
  const env = getSupabaseEnv();
  if (!env) return response;
  // Bez cookies sesji nie ma czego odświeżać (oszczędza zapytania do Auth).
  if (!request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return response;

  const supabase = createServerClient<Database>(env.url, env.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}
