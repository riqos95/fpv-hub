import type { Locale } from "@fpv/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { AuthCard } from "@/modules/auth/auth-card";
import { authMetadata, NotConfigured, type AuthPageProps } from "@/modules/auth/page-helpers";
import { RegisterForm } from "@/modules/auth/register-form";

// Zależy od sesji użytkownika (cookies): zawsze renderowane na żądanie.
export const dynamic = "force-dynamic";

export const generateMetadata = authMetadata("register");

export default async function RegisterPage({ params }: AuthPageProps) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("auth");
  const { user } = await getCurrentUser();
  if (user) redirect({ href: "/settings/profile", locale: locale as Locale });

  return (
    <AuthCard title={t("register.title")} description={t("register.description")}>
      <div className="space-y-4">
        <NotConfigured />
        {isSupabaseConfigured() && <RegisterForm />}
      </div>
    </AuthCard>
  );
}
