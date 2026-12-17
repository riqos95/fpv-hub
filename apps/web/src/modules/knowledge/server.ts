import "server-only";
import { getOwnRole } from "@fpv/db";
import { cache } from "react";
import { getCurrentUser } from "@/lib/supabase/server";

/**
 * Kontekst redakcji bazy wiedzy. Pisać mogą wyłącznie osoby z rolą (owner/moderator) w sesji aal2 (MFA);
 * to samo egzekwuje baza (RLS `private.is_staff_mfa()`), tu tylko decydujemy, co pokazać.
 */
export const getEditorContext = cache(async () => {
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return { supabase, user, role: null, aal2: false, canWrite: false } as const;
  const [role, { data: aal }] = await Promise.all([getOwnRole(supabase, user.id), supabase.auth.mfa.getAuthenticatorAssuranceLevel()]);
  const aal2 = aal?.currentLevel === "aal2";
  return { supabase, user, role, aal2, canWrite: role !== null && aal2 } as const;
});

/** Czy zalogowana osoba może edytować dany artykuł (owner: każdy, moderator: własny). */
export function canEditArticle(ctx: { role: string | null; aal2: boolean; user: { id: string } | null }, authorId: string | null): boolean {
  if (!ctx.user || !ctx.role || !ctx.aal2) return false;
  return ctx.role === "owner" || authorId === ctx.user.id;
}
