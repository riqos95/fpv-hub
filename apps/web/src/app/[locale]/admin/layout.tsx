import type { Locale } from "@fpv/i18n";
import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionMessages } from "@/i18n/section-messages";
import { Link } from "@/i18n/navigation";
import { AdminNav } from "@/modules/admin/nav";
import { getAdminContext, requireAdmin } from "@/modules/admin/server";

// Panel zależy od sesji (cookies, rola, MFA): zawsze renderowany na żądanie.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin");
  return { title: t("title"), robots: { index: false, follow: false } };
}

/**
 * Panel admina: dostęp tylko dla owner/moderator (inni: 404), dane tylko w sesji z MFA (aal2).
 * To warstwa interfejsu; uprawnienia każdego odczytu i każdej operacji sprawdza baza.
 */
export default async function AdminLayout({ children, params }: LayoutProps<"/[locale]/admin">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ready = await requireAdmin(locale, "/admin");
  const ctx = await getAdminContext();
  const t = await getTranslations("admin");

  if (!ready) {
    return (
      <div className="animate-fade-up mx-auto max-w-2xl space-y-5">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <Alert variant="warning" data-testid="admin-mfa-required">
          <p className="font-medium">{t("mfa.title")}</p>
          <p className="mt-1">{t("mfa.body")}</p>
        </Alert>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={{ pathname: "/auth/mfa", query: { next: "/admin" } }}>
              <ShieldCheck aria-hidden />
              {t("mfa.confirm")}
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/settings/security">{t("mfa.setup")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const [{ count }, pending, feedback] = await Promise.all([
    ready.supabase.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
    ready.supabase.from("components").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ready.supabase.from("feedback").select("id", { count: "exact", head: true }).eq("status", "new"),
  ]);
  return (
    <SectionMessages namespace="admin">
      <div className="animate-fade-up grid gap-6 lg:grid-cols-[14rem_1fr]">
        <div className="min-w-0 space-y-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
            <Badge variant={ctx.role === "owner" ? "default" : "muted"} data-testid="admin-role">
              {t(`roles.${ready.role}`)}
            </Badge>
          </div>
          <AdminNav isOwner={ready.role === "owner"} openReports={count ?? null} pendingSubmissions={pending.count ?? null} newFeedback={feedback.count ?? null} />
        </div>
        <div className="min-w-0 space-y-6">{children}</div>
      </div>
    </SectionMessages>
  );
}
