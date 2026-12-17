import "server-only";
import type { Locale } from "@fpv/i18n";
import { getOwnRole } from "@fpv/db";
import { notFound } from "next/navigation";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/supabase/server";

/**
 * Kontekst panelu admina. Decyduje tylko o tym, co pokazać: każdą operację i każdy odczyt danych
 * wrażliwych autoryzuje baza (RLS + funkcje RPC z `private.require_staff_mfa`).
 */
export const getAdminContext = cache(async () => {
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return { supabase, user, role: null, aal2: false } as const;
  const [role, { data: aal }] = await Promise.all([getOwnRole(supabase, user.id), supabase.auth.mfa.getAuthenticatorAssuranceLevel()]);
  return { supabase, user, role, aal2: aal?.currentLevel === "aal2" } as const;
});

export type AdminContext = Awaited<ReturnType<typeof getAdminContext>>;

/**
 * Strażnik stron panelu: anonim → logowanie, brak roli → 404 (nie zdradzamy istnienia panelu),
 * brak MFA → layout pokazuje prośbę o potwierdzenie (strony podrzędne nie są renderowane).
 * `ownerOnly`: sekcje tylko dla ownera (komponenty, kategorie, audit log).
 */
export async function requireAdmin(locale: string, path: string, opts: { ownerOnly?: boolean } = {}) {
  const ctx = await getAdminContext();
  if (!ctx.supabase) notFound();
  if (!ctx.user) redirect({ href: { pathname: "/auth/login", query: { next: path } }, locale: locale as Locale });
  if (!ctx.role) notFound();
  if (opts.ownerOnly && ctx.role !== "owner") notFound();
  // Bez MFA layout pokazuje prośbę o potwierdzenie; strona nie pobiera danych (baza i tak by odmówiła).
  if (!ctx.aal2) return null;
  return ctx as typeof ctx & { supabase: NonNullable<typeof ctx.supabase>; user: NonNullable<typeof ctx.user>; role: NonNullable<typeof ctx.role> };
}
