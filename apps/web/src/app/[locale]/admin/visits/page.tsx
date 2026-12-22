import { getVisitStats } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/modules/admin/server";
import { AdminHeader } from "@/modules/admin/ui";
import { VisitStatsView } from "@/modules/admin/visit-stats";

/** Odwiedziny strony: tylko owner z MFA (inni: 404; baza i tak odmawia). */
export default async function Page({ params }: PageProps<"/[locale]/admin/visits">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin/visits", { ownerOnly: true });
  if (!ctx) return null;
  const t = await getTranslations("admin.visits");
  const stats = await getVisitStats(ctx.supabase);
  return (
    <>
      <AdminHeader title={t("title")} description={t("description")} />
      <VisitStatsView stats={stats} locale={locale} />
    </>
  );
}
