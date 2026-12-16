import type { Locale } from "@fpv/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { AuthCard } from "@/modules/auth/auth-card";
import { authMetadata, type AuthPageProps } from "@/modules/auth/page-helpers";
import { ResetPasswordForm } from "@/modules/auth/password-forms";

// Zależy od sesji użytkownika (cookies): zawsze renderowane na żądanie.
export const dynamic = "force-dynamic";

export const generateMetadata = authMetadata("reset");

export default async function ResetPasswordPage({ params }: AuthPageProps) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("auth");
  const { user } = await getCurrentUser();
  return (
    <AuthCard title={t("reset.title")} description={t("reset.description")}>
      {user ? (
        <ResetPasswordForm />
      ) : (
        <Alert variant="warning">
          <p>{t("reset.noSession")}</p>
          <Link href="/auth/forgot-password" className="font-medium text-accent hover:underline">
            {t("forgot.title")}
          </Link>
        </Alert>
      )}
    </AuthCard>
  );
}
