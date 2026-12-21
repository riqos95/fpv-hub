"use client";

import { avatarUrl, getOwnRole, getProfileById, type AppRole } from "@fpv/db";
import { createContext, startTransition, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";
import { getSupabaseEnv, isSupabaseConfigured } from "./supabase/env";
import { hasSessionCookie, loadBrowserClient } from "./supabase/lazy";

/**
 * Stan sesji dla interfejsu (nawigacja, menu użytkownika). NIE służy do autoryzacji:
 * dostęp do danych egzekwuje RLS w bazie, a strony chronione sprawdzają sesję na serwerze.
 */
export type NavSession = {
  status: "loading" | "anonymous" | "authenticated";
  isAuthenticated: boolean;
  isStaff: boolean;
  user: { id: string; username: string; name: string; avatarUrl: string | null; role: AppRole | null } | null;
};

const ANONYMOUS: NavSession = { status: "anonymous", isAuthenticated: false, isStaff: false, user: null };
const LOADING: NavSession = { ...ANONYMOUS, status: "loading" };

const SessionContext = createContext<NavSession>(ANONYMOUS);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSessionNow] = useState<NavSession>(() => (isSupabaseConfigured() ? LOADING : ANONYMOUS));
  // Przejście, nie pilna zmiana: pilna przerwałaby uruchamianie treści, która dopiero dochodzi z serwera
  // (React rysowałby ją od nowa i zostawiał w dokumencie ukrytą kopię).
  const setSession = useCallback((s: NavSession) => startTransition(() => setSessionNow(s)), []);
  const pathname = usePathname();
  // Id użytkownika, dla którego pokazujemy stan; null = anonim, undefined = jeszcze nie wczytano.
  const loadedFor = useRef<string | null | undefined>(undefined);
  const syncRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    const env = getSupabaseEnv();
    if (!env) return;
    let cancelled = false;
    let connecting: ReturnType<typeof connect> | null = null;
    let unsubscribe = () => {};

    async function load(supabase: NonNullable<Awaited<ReturnType<typeof loadBrowserClient>>> | null, userId: string | null) {
      loadedFor.current = userId;
      if (!userId || !supabase || !env) {
        if (!cancelled) setSession(ANONYMOUS);
        return;
      }
      try {
        const [profile, role] = await Promise.all([getProfileById(supabase, userId), getOwnRole(supabase, userId)]);
        // W trakcie wczytywania ktoś mógł się wylogować albo zmienić konto.
        if (cancelled || loadedFor.current !== userId) return;
        setSession({
          status: "authenticated",
          isAuthenticated: true,
          isStaff: role !== null,
          user: profile
            ? {
                id: userId,
                username: profile.username,
                name: profile.display_name ?? profile.username,
                avatarUrl: avatarUrl(env.url, profile.avatar_path),
                role,
              }
            : null,
        });
      } catch {
        if (!cancelled) setSession(ANONYMOUS);
      }
    }

    /** Pierwsze użycie klienta: subskrypcja od razu zgłasza bieżącą sesję (INITIAL_SESSION). */
    async function connect() {
      const supabase = await loadBrowserClient();
      if (!supabase || cancelled) return null;
      const { data } = supabase.auth.onAuthStateChange((event, s) => {
        if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
          // Poza callbackiem (zalecenie Supabase: bez await w onAuthStateChange).
          setTimeout(() => void load(supabase, s?.user.id ?? null), 0);
        }
      });
      unsubscribe = () => data.subscription.unsubscribe();
      return supabase;
    }

    /**
     * Logowanie i wylogowanie dzieją się w akcjach serwera (ciasteczka zmienia serwer), więc klient nie
     * dostaje zdarzenia. Po każdej nawigacji porównujemy ciasteczka ze stanem menu. Gość (bez ciasteczka
     * sesji) w ogóle nie pobiera klienta Supabase.
     */
    syncRef.current = async () => {
      if (!connecting) {
        if (!hasSessionCookie()) {
          if (loadedFor.current !== null) await load(null, null);
          return;
        }
        connecting = connect();
        // Brak sieci przy pobieraniu klienta: spróbujemy przy następnej nawigacji.
        await connecting.catch(() => {
          connecting = null;
          if (!cancelled) setSession(ANONYMOUS);
        });
        return;
      }
      const supabase = await connecting.catch(() => null);
      if (!supabase || loadedFor.current === undefined) return;
      const { data } = await supabase.auth.getSession();
      const id = data.session?.user.id ?? null;
      if (id !== loadedFor.current) await load(supabase, id);
    };
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [setSession]);

  useEffect(() => {
    void syncRef.current();
  }, [pathname]);

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export function useSession(): NavSession {
  return useContext(SessionContext);
}
