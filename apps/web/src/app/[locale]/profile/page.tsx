import { getProfileById } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import { redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/supabase/server";

// Zależy od sesji użytkownika (cookies): zawsze renderowane na żądanie.
export const dynamic = "force-dynamic";

/** /profile → publiczny profil zalogowanego użytkownika. */
export default async function OwnProfileRedirect({ params }: PageProps<"/[locale]/profile">) {
  const { locale } = await params;
  const l = locale as Locale;
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) redirect({ href: { pathname: "/auth/login", query: { next: "/profile" } }, locale: l });
  const profile = await getProfileById(supabase!, user!.id);
  redirect({ href: profile ? `/u/${profile.username}` : "/settings/profile", locale: l });
}
