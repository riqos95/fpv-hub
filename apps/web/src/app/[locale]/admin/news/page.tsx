import type { Locale } from "@fpv/i18n";
import { listAllNews } from "@fpv/db";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { NewsForm } from "@/modules/admin/forms";
import { requireAdmin } from "@/modules/admin/server";
import { AdminHeader, Empty, formatDateTime } from "@/modules/admin/ui";

export default async function Page({ params }: PageProps<"/[locale]/admin/news">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin/news");
  if (!ctx) return null;
  const t = await getTranslations("admin.news");
  const news = await listAllNews(ctx.supabase);

  return (
    <>
      <AdminHeader title={t("title")} description={t("description")} />
      <Card className="space-y-3 p-5">
        <h3 className="font-semibold">{t("new")}</h3>
        <NewsForm initial={{ id: null, title: "", body: "", linkUrl: "", published: true }} />
      </Card>
      {news.length === 0 ? (
        <Empty>{t("empty")}</Empty>
      ) : (
        <ul className="space-y-3" data-testid="news-list">
          {news.map((n) => {
            const editable = ctx.role === "owner" || n.author_id === ctx.user.id;
            return (
              <li key={n.id}>
                <Card className="space-y-3 p-4" data-testid="news-item">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant={n.published_at ? "default" : "muted"}>{n.published_at ? t("statusPublished") : t("statusDraft")}</Badge>
                    <span>{n.author ? `@${n.author.username}` : "—"}</span>
                    <span>{formatDateTime(n.published_at ?? n.created_at, locale)}</span>
                  </div>
                  {editable ? (
                    <details>
                      <summary className="cursor-pointer font-medium">{n.title}</summary>
                      <div className="mt-3">
                        <NewsForm initial={{ id: n.id, title: n.title, body: n.body, linkUrl: n.link_url ?? "", published: !!n.published_at }} />
                      </div>
                    </details>
                  ) : (
                    <div>
                      <p className="font-medium">{n.title}</p>
                      <p className="whitespace-pre-line text-sm text-muted-foreground">{n.body}</p>
                    </div>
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
