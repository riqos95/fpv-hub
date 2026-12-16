import type { Locale } from "@fpv/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { AuthCard } from "@/modules/auth/auth-card";
import { MfaForm } from "@/modules/auth/mfa-form";
import { authMetadata, readNext, type AuthPageProps } from "@/modules/auth/page-helpers";

// Zależy od sesji użytkownika (cookies): zawsze renderowane na żądanie.
export const dynamic = "force-dynamic";

export const generateMetadata = authMetadata("mfa");

export default async function MfaPage({ params, searchParams }: AuthPageProps) {
  const { locale } = await params;
  const l = locale as Locale;
  setRequestLocale(l);
  const t = await getTranslations("auth");
  const next = await readNext(searchParams);

  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) redirect({ href: { pathname: "/auth/login", query: { next } }, locale: l });
  const { data: aal } = await supabase!.auth.mfa.getAuthenticatorAssuranceLevel();
  if (!aal || aal.currentLevel === "aal2" || aal.nextLevel !== "aal2") redirect({ href: next, locale: l });

  return (
    <AuthCard title={t("mfa.title")} description={t("mfa.description")}>
      <MfaForm next={next} />
    </AuthCard>
  );
}
