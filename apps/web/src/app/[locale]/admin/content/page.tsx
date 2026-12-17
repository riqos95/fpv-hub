import { adminPage, adminQuery } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import { listModContent, MOD_CONTENT_TYPES, type ModContentType } from "@fpv/db";
import { ExternalLink } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { ModerationControls } from "@/modules/admin/controls";
import { requireAdmin } from "@/modules/admin/server";
import { AdminHeader, Empty, FilterTabs, formatDateTime, Pager, SearchForm, truncate } from "@/modules/admin/ui";

export default async function Page({ params, searchParams }: PageProps<"/[locale]/admin/content">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin/content");
  if (!ctx) return null;
  const sp = await searchParams;
  const type = (MOD_CONTENT_TYPES as readonly string[]).includes(String(sp.type)) ? (sp.type as ModContentType) : "post";
  const hiddenOnly = sp.hidden === "1";
  const q = adminQuery(sp.q);
  const page = adminPage(sp.page);
  const t = await getTranslations("admin.content");
  const tt = await getTranslations("admin.typesPlural");
  const { items, hasMore } = await listModContent(ctx.supabase, { type, hiddenOnly, query: q, page: page - 1 });
  const query = { type, hidden: hiddenOnly ? "1" : undefined, q: q || undefined };

  return (
    <>
      <AdminHeader title={t("title")} description={t("description")} />
      <div className="space-y-3">
        <FilterTabs pathname="/admin/content" query={query} param="type" value={type} label={t("typeLabel")} options={MOD_CONTENT_TYPES.map((v) => ({ value: v, label: tt(v) }))} />
        <FilterTabs
          pathname="/admin/content"
          query={query}
          param="hidden"
          value={hiddenOnly ? "1" : "0"}
          label={t("visibilityLabel")}
          options={[
            { value: "0", label: t("all") },
            { value: "1", label: t("hiddenOnly") },
          ]}
        />
        <SearchForm query={q} hidden={{ type, ...(hiddenOnly ? { hidden: "1" } : {}) }} placeholder={t("search")} />
      </div>
      {items.length === 0 ? (
        <Empty>{t("empty")}</Empty>
      ) : (
        <ul className="space-y-3" data-testid="content-list">
          {items.map((it) => (
            <li key={it.id}>
              <Card className="space-y-2 p-4" data-testid="content-item">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {it.hidden_at && <Badge variant="warning">{t("hidden")}</Badge>}
                  {it.author ? <Link href={`/u/${it.author.username}`} className="hover:text-foreground">{`@${it.author.username}`}</Link> : <span>{t("noAuthor")}</span>}
                  <span>{formatDateTime(it.created_at, locale)}</span>
                  {it.href && (
                    <Link href={it.href} className="inline-flex items-center gap-1 hover:text-foreground">
                      <ExternalLink className="size-3" aria-hidden />
                      {t("open")}
                    </Link>
                  )}
                </div>
                <p className="whitespace-pre-line break-words text-sm">{truncate(it.title, 300)}</p>
                {it.hidden_reason && <p className="text-xs text-muted-foreground">{t("reason", { reason: it.hidden_reason })}</p>}
                <ModerationControls type={it.type} id={it.id} hidden={!!it.hidden_at} />
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Pager pathname="/admin/content" query={query} page={page} hasMore={hasMore} />
    </>
  );
}
