import type { Locale } from "@fpv/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { AuthCard } from "@/modules/auth/auth-card";
import { authMetadata, NotConfigured, type AuthPageProps } from "@/modules/auth/page-helpers";
import { ForgotPasswordForm } from "@/modules/auth/password-forms";

// Zależy od sesji użytkownika (cookies): zawsze renderowane na żądanie.
export const dynamic = "force-dynamic";

export const generateMetadata = authMetadata("forgot");

export default async function ForgotPasswordPage({ params }: AuthPageProps) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("auth");
  return (
    <AuthCard title={t("forgot.title")} description={t("forgot.description")}>
      <div className="space-y-4">
        <NotConfigured />
        {isSupabaseConfigured() && <ForgotPasswordForm />}
      </div>
    </AuthCard>
  );
}
