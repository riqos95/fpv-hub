"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "@/i18n/navigation";
import { useSession } from "@/lib/session";
import { getSupabaseEnv } from "@/lib/supabase/env";

/** Domena, z której ktoś przyszedł; puste przy wejściu bezpośrednim i przejściach wewnątrz aplikacji. */
function referrerHost(): string | null {
  try {
    const host = new URL(document.referrer).hostname;
    return host === window.location.hostname ? null : host;
  } catch {
    return null;
  }
}

/**
 * Licznik odwiedzin dla ownera (panel → Odwiedziny). Bez ciasteczek i identyfikatorów: wysyła tylko adres
 * strony i domenę źródła, liczy baza (migracja 20270101100000_visit_stats). Pomija zespół i testy automatyczne.
 */
export function VisitTracker() {
  const pathname = usePathname();
  const { status, isStaff } = useSession();
  const last = useRef<string | null>(null);

  useEffect(() => {
    const env = getSupabaseEnv();
    if (!env || status === "loading" || isStaff || navigator.webdriver || last.current === pathname || pathname.startsWith("/admin")) return;
    last.current = pathname;
    const installed = window.matchMedia("(display-mode: standalone)").matches;
    void fetch(`${env.url}/rest/v1/rpc/track_visit`, {
      method: "POST",
      keepalive: true,
      headers: { apikey: env.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        p_path: pathname,
        p_referrer: referrerHost(),
        p_source: installed ? "app" : new URLSearchParams(window.location.search).get("z"),
      }),
    }).catch(() => undefined);
  }, [pathname, status, isStaff]);
  return null;
}
