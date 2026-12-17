import type { Locale } from "@fpv/i18n";
import { getAdminOverview } from "@fpv/db";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/modules/admin/server";
import { AdminHeader } from "@/modules/admin/ui";

// Limity planu Supabase Free (docs/free-tier-limits.md).
const DB_LIMIT = 500 * 1024 * 1024;
const STORAGE_LIMIT = 1024 * 1024 * 1024;

function Usage({ label, used, limit, locale }: { label: string; used: number; limit: number; locale: string }) {
  const pct = Math.min(100, (used / limit) * 100);
  const fmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {`${fmt.format(used / 1024 / 1024)} / ${fmt.format(limit / 1024 / 1024)} MB (${fmt.format(pct)}%)`}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="meter" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className={cn("h-full rounded-full", pct >= 80 ? "bg-danger" : pct >= 60 ? "bg-warning" : "bg-accent")} style={{ width: `${Math.max(pct, 1)}%` }} />
      </div>
    </div>
  );
}

export default async function Page({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin");
  if (!ctx) return null;
  const t = await getTranslations("admin.overview");
  const o = await getAdminOverview(ctx.supabase);
  const nf = new Intl.NumberFormat(locale);
  const stats = [
    { key: "openReports", value: o.open_reports, href: "/admin/reports", warn: o.open_reports > 0 },
    { key: "users", value: o.users, href: "/admin/users" },
    { key: "users7d", value: o.users_7d, href: "/admin/users" },
    { key: "activeBans", value: o.active_bans, href: { pathname: "/admin/users", query: { filter: "banned" } } },
    { key: "hidden", value: o.hidden, href: { pathname: "/admin/content", query: { hidden: "1" } } },
    { key: "posts", value: o.posts, href: { pathname: "/admin/content", query: { type: "post" } } },
    { key: "builds", value: o.builds, href: { pathname: "/admin/content", query: { type: "build" } } },
    { key: "spots", value: o.spots, href: { pathname: "/admin/content", query: { type: "spot" } } },
    { key: "articles", value: o.articles, href: "/admin/articles" },
    { key: "components", value: o.components, href: ctx.role === "owner" ? "/admin/components" : "/components" },
  ] as const;
  const near = o.db_bytes / DB_LIMIT >= 0.8 || o.storage_bytes / STORAGE_LIMIT >= 0.8;
  return (
    <>
      <AdminHeader title={t("title")} description={t("description")} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" data-testid="admin-stats">
        {stats.map((s) => (
          <Link key={s.key} href={s.href} className="rounded-lg border border-border bg-surface p-4 transition-colors hover:border-accent/50">
            <p className="text-xs text-muted-foreground">{t(`stats.${s.key}`)}</p>
            <p className={cn("mt-1 text-2xl font-semibold tabular-nums", "warn" in s && s.warn && "text-warning")} data-testid={`stat-${s.key}`}>
              {nf.format(s.value)}
            </p>
          </Link>
        ))}
      </div>
      <Card className="space-y-4 p-5">
        <div className="space-y-1">
          <h3 className="font-semibold">{t("limitsTitle")}</h3>
          <p className="text-sm text-muted-foreground">{t("limitsBody")}</p>
        </div>
        <Usage label={t("db")} used={o.db_bytes} limit={DB_LIMIT} locale={locale} />
        <Usage label={t("storage")} used={o.storage_bytes} limit={STORAGE_LIMIT} locale={locale} />
        {near && <Alert variant="warning">{t("nearLimit")}</Alert>}
      </Card>
    </>
  );
}
