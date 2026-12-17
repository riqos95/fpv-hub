import { adminPage, adminQuery } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import { listAdminUsers } from "@fpv/db";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { UserControls } from "@/modules/admin/controls";
import { requireAdmin } from "@/modules/admin/server";
import { AdminHeader, Empty, FilterTabs, formatDateTime, Pager, SearchForm } from "@/modules/admin/ui";

const FILTERS = ["all", "staff", "banned"] as const;

export default async function Page({ params, searchParams }: PageProps<"/[locale]/admin/users">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin/users");
  if (!ctx) return null;
  const sp = await searchParams;
  const filter = (FILTERS as readonly string[]).includes(String(sp.filter)) ? (sp.filter as (typeof FILTERS)[number]) : "all";
  const q = adminQuery(sp.q, 40);
  const page = adminPage(sp.page);
  const t = await getTranslations("admin.users");
  const tr = await getTranslations("admin.roles");
  const { users, hasMore } = await listAdminUsers(ctx.supabase, { filter, query: q, page: page - 1 });
  const query = { filter, q: q || undefined };

  return (
    <>
      <AdminHeader title={t("title")} description={ctx.role === "owner" ? t("descriptionOwner") : t("descriptionModerator")} />
      <div className="space-y-3">
        <FilterTabs pathname="/admin/users" query={query} param="filter" value={filter} label={t("filterLabel")} options={FILTERS.map((f) => ({ value: f, label: t(`filters.${f}`) }))} />
        <SearchForm query={q} hidden={{ filter }} placeholder={t("search")} />
      </div>
      {users.length === 0 ? (
        <Empty>{t("empty")}</Empty>
      ) : (
        <ul className="space-y-3" data-testid="users-list">
          {users.map((u) => (
            <li key={u.id}>
              <Card className="space-y-3 p-4" data-testid={`user-row-${u.username}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/u/${u.username}`} className="font-medium hover:underline">{`@${u.username}`}</Link>
                  {u.display_name && <span className="text-sm text-muted-foreground">{u.display_name}</span>}
                  {u.role && <Badge variant={u.role === "owner" ? "default" : "muted"}>{tr(u.role)}</Badge>}
                  {u.ban && (
                    <Badge variant="warning" data-testid="user-banned">
                      {u.ban.expires_at ? t("bannedUntil", { date: formatDateTime(u.ban.expires_at, locale) }) : t("bannedForever")}
                    </Badge>
                  )}
                  <span className="ml-auto text-xs text-muted-foreground">{t("joined", { date: formatDateTime(u.created_at, locale) })}</span>
                </div>
                {u.ban && <p className="text-xs text-muted-foreground">{t("banReasonShown", { reason: u.ban.reason })}</p>}
                <UserControls userId={u.id} username={u.username} banned={!!u.ban} role={u.role} viewerRole={ctx.role} isSelf={u.id === ctx.user.id} />
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Pager pathname="/admin/users" query={query} page={page} hasMore={hasMore} />
    </>
  );
}
