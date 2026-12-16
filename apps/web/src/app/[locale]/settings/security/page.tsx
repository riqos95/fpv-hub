import { getOwnRole } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { MfaManager } from "@/modules/settings/mfa-manager";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("security"), robots: { index: false } };
}

export default async function SecuritySettingsPage({ params, searchParams }: PageProps<"/[locale]/settings/security">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const sp = await searchParams;
  const t = await getTranslations("security");
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) notFound();

  const [role, { data: factors }, { data: aal }] = await Promise.all([
    getOwnRole(supabase, user.id),
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  const hasMfa = (factors?.totp ?? []).some((f) => f.status === "verified");
  const isStaff = role !== null;

  return (
    <div className="space-y-5">
      {sp.passwordChanged === "1" && <Alert variant="success">{t("passwordChanged")}</Alert>}
      {isStaff && !hasMfa && (
        <Alert variant="warning" data-testid="staff-mfa-warning">
          <p className="font-medium">{t("staffMfaRequired.title")}</p>
          <p>{t("staffMfaRequired.body")}</p>
        </Alert>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{t("account.title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">{t("account.email")}</span>
            <span className="font-medium">{user.email}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">{t("account.role")}</span>
            <Badge variant={isStaff ? "default" : "muted"} data-testid="role-badge">
              {t(`roles.${role ?? "user"}`)}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">{t("account.session")}</span>
            <Badge variant={aal?.currentLevel === "aal2" ? "default" : "muted"}>
              {aal?.currentLevel === "aal2" ? t("account.aal2") : t("account.aal1")}
            </Badge>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex-col items-start">
          <CardTitle>{t("mfa.title")}</CardTitle>
          <CardDescription>{t("mfa.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <MfaManager />
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex-col items-start">
          <CardTitle>{t("password.title")}</CardTitle>
          <CardDescription>{t("password.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="secondary">
            <Link href="/auth/reset-password">{t("password.change")}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
