"use client";

import { avatarUrl, getOwnRole, getProfileById, type AppRole } from "@fpv/db";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";
import { getSupabaseEnv } from "./supabase/env";
import { getBrowserClient } from "./supabase/client";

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
  const [session, setSession] = useState<NavSession>(() => (getBrowserClient() ? LOADING : ANONYMOUS));
  const pathname = usePathname();
  // Id użytkownika, dla którego pokazujemy stan; null = anonim, undefined = jeszcze nie wczytano.
  const loadedFor = useRef<string | null | undefined>(undefined);
  const loadRef = useRef<(userId: string | null) => Promise<void>>(async () => {});

  useEffect(() => {
    const supabase = getBrowserClient();
    const env = getSupabaseEnv();
    if (!supabase || !env) return;
    let cancelled = false;

    async function load(userId: string | null) {
      if (!supabase || !env) return;
      loadedFor.current = userId;
      if (!userId) {
        if (!cancelled) setSession(ANONYMOUS);
        return;
      }
      try {
        const [profile, role] = await Promise.all([getProfileById(supabase, userId), getOwnRole(supabase, userId)]);
        if (cancelled) return;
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

    loadRef.current = load;
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        // Poza callbackiem (zalecenie Supabase: bez await w onAuthStateChange).
        setTimeout(() => void load(s?.user.id ?? null), 0);
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Logowanie i wylogowanie dzieją się w akcjach serwera (ciasteczka zmienia serwer), więc
  // klient nie dostaje zdarzenia. Po każdej nawigacji porównujemy sesję z ciasteczek ze stanem menu.
  useEffect(() => {
    const supabase = getBrowserClient();
    if (!supabase || loadedFor.current === undefined) return;
    void supabase.auth.getSession().then(({ data }) => {
      const id = data.session?.user.id ?? null;
      if (id !== loadedFor.current) void loadRef.current(id);
    });
  }, [pathname]);

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export function useSession(): NavSession {
  return useContext(SessionContext);
}
