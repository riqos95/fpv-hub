import type { Locale } from "@fpv/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { Alert } from "@/components/ui/alert";
import { AuthCard } from "@/modules/auth/auth-card";
import { LoginForm } from "@/modules/auth/login-form";
import { authMetadata, NotConfigured, readNext, type AuthPageProps } from "@/modules/auth/page-helpers";

// Zależy od sesji użytkownika (cookies): zawsze renderowane na żądanie.
export const dynamic = "force-dynamic";

export const generateMetadata = authMetadata("login");

export default async function LoginPage({ params, searchParams }: AuthPageProps) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("auth");
  const next = await readNext(searchParams);
  const sp = await searchParams;

  const { user } = await getCurrentUser();
  if (user) redirect({ href: next, locale: locale as Locale });

  return (
    <AuthCard title={t("login.title")} description={t("login.description")}>
      <div className="space-y-4">
        <NotConfigured />
        {sp.error === "callback" && <Alert variant="danger">{t("errors.callback")}</Alert>}
        {isSupabaseConfigured() && <LoginForm next={next} />}
      </div>
    </AuthCard>
  );
}
