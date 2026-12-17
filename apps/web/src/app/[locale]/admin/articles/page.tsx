import { adminQuery } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import { listAdminArticles } from "@fpv/db";
import { Pencil, Plus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/modules/admin/server";
import { AdminHeader, Empty, FilterTabs, formatDateTime, SearchForm } from "@/modules/admin/ui";

const STATUSES = ["all", "draft", "published"] as const;

export default async function Page({ params, searchParams }: PageProps<"/[locale]/admin/articles">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin/articles");
  if (!ctx) return null;
  const sp = await searchParams;
  const status = (STATUSES as readonly string[]).includes(String(sp.status)) ? (sp.status as (typeof STATUSES)[number]) : "all";
  const q = adminQuery(sp.q);
  const t = await getTranslations("admin.articles");
  const articles = await listAdminArticles(ctx.supabase, { status, query: q });

  return (
    <>
      <AdminHeader
        title={t("title")}
        description={ctx.role === "owner" ? t("descriptionOwner") : t("descriptionModerator")}
        actions={
          <Button asChild size="sm">
            <Link href="/knowledge/new" data-testid="admin-new-article">
              <Plus aria-hidden />
              {t("new")}
            </Link>
          </Button>
        }
      />
      <div className="space-y-3">
        <FilterTabs pathname="/admin/articles" query={{ status, q: q || undefined }} param="status" value={status} label={t("statusLabel")} options={STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))} />
        <SearchForm query={q} hidden={{ status }} placeholder={t("search")} />
      </div>
      {articles.length === 0 ? (
        <Empty>{t("empty")}</Empty>
      ) : (
        <ul className="space-y-2" data-testid="admin-articles">
          {articles.map((a) => {
            const editable = ctx.role === "owner" || a.author_id === ctx.user.id;
            return (
              <li key={a.id}>
                <Card className="flex flex-wrap items-center gap-3 p-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <Link href={`/knowledge/${a.slug}`} className="block truncate font-medium hover:underline">
                      {a.title}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant={a.published_at ? "default" : "muted"}>{a.published_at ? t("status.published") : t("status.draft")}</Badge>
                      {a.is_demo && <Badge variant="warning">{t("demo")}</Badge>}
                      {a.category && <span>{locale === "en" ? a.category.name_en : a.category.name_pl}</span>}
                      <span>{a.author ? `@${a.author.username}` : t("editorial")}</span>
                      <span>{t("updated", { date: formatDateTime(a.updated_at, locale) })}</span>
                    </div>
                  </div>
                  {editable && (
                    <Button asChild size="sm" variant="secondary">
                      <Link href={`/knowledge/${a.slug}/edit`}>
                        <Pencil aria-hidden />
                        {t("edit")}
                      </Link>
                    </Button>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
