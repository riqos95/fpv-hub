import { adminPage } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import { listReports, REPORT_STATUSES, reportTargetAuthor, type AdminReport, type ReportStatus } from "@fpv/db";
import { ExternalLink } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { ModerationControls, ReportStatusControls, UserControls } from "@/modules/admin/controls";
import { requireAdmin } from "@/modules/admin/server";
import { AdminHeader, Empty, FilterTabs, formatDateTime, Pager, truncate } from "@/modules/admin/ui";

function target(r: AdminReport): { type: string; id: string; text: string; hidden: boolean; href: string } | null {
  if (r.post) return { type: "post", id: r.post.id, text: r.post.body, hidden: !!r.post.hidden_at, href: `/community/post/${r.post.id}` };
  if (r.comment) {
    const c = r.comment;
    const href = c.post_id ? `/community/post/${c.post_id}` : c.build_id ? `/builds/${c.build_id}` : c.spot_id ? `/spots/${c.spot_id}` : "/knowledge";
    return { type: "comment", id: c.id, text: c.body, hidden: !!c.hidden_at, href };
  }
  if (r.build) return { type: "build", id: r.build.id, text: r.build.name, hidden: !!r.build.hidden_at, href: `/builds/${r.build.id}` };
  if (r.review)
    return { type: "review", id: r.review.id, text: `${"★".repeat(r.review.rating)} ${r.review.body ?? ""}`, hidden: !!r.review.hidden_at, href: `/components/${r.review.component_id}` };
  if (r.spot) return { type: "spot", id: r.spot.id, text: r.spot.name, hidden: !!r.spot.hidden_at, href: `/spots/${r.spot.id}` };
  return null;
}

/** Id kont z aktywną blokadą (bez daty wygaśnięcia albo z datą w przyszłości). */
function activeBanIds(bans: { user_id: string; expires_at: string | null }[]): Set<string> {
  const now = Date.now();
  return new Set(bans.filter((b) => !b.expires_at || new Date(b.expires_at).getTime() > now).map((b) => b.user_id));
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/admin/reports">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin/reports");
  if (!ctx) return null;
  const sp = await searchParams;
  const status = (REPORT_STATUSES as readonly string[]).includes(String(sp.status)) ? (sp.status as ReportStatus) : "open";
  const page = adminPage(sp.page);
  const t = await getTranslations("admin.reports");
  const tr = await getTranslations("community.report.reasons");
  const tt = await getTranslations("admin.types");
  const { reports, hasMore } = await listReports(ctx.supabase, { status, page: page - 1 });
  // Rola i blokada autorów zgłoszonych treści: przyciski pokazujemy tylko tam, gdzie baza pozwoli.
  const authorIds = [...new Set(reports.map(reportTargetAuthor).flatMap((a) => (a ? [a.id] : [])))];
  const [roles, bans] = authorIds.length
    ? await Promise.all([
        ctx.supabase.from("user_roles").select("user_id, role").in("user_id", authorIds),
        ctx.supabase.from("account_bans").select("user_id, expires_at").in("user_id", authorIds),
      ])
    : [{ data: [] }, { data: [] }];
  const roleOf = new Map((roles.data ?? []).map((r) => [r.user_id, r.role]));
  const banned = activeBanIds(bans.data ?? []);

  return (
    <>
      <AdminHeader title={t("title")} description={t("description")} />
      <FilterTabs
        pathname="/admin/reports"
        query={{}}
        param="status"
        value={status}
        label={t("statusLabel")}
        options={REPORT_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))}
      />
      {reports.length === 0 ? (
        <Empty>{t(`empty.${status}`)}</Empty>
      ) : (
        <ul className="space-y-3" data-testid="reports-list">
          {reports.map((r) => {
            const tg = target(r);
            const author = reportTargetAuthor(r);
            return (
              <li key={r.id}>
                <Card className="space-y-3 p-4" data-testid="report-item">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="warning">{tr(r.reason as never)}</Badge>
                    <Badge variant="muted">{tt(r.target_type as never)}</Badge>
                    {tg?.hidden && <Badge variant="muted">{t("targetHidden")}</Badge>}
                    <span className="text-muted-foreground">
                      {t("reportedBy", { user: r.reporter?.username ?? "—", date: formatDateTime(r.created_at, locale) })}
                    </span>
                  </div>
                  {r.details && <p className="text-sm">{t("details", { text: r.details })}</p>}
                  {r.evidence && (
                    <div className="space-y-1 rounded-md border border-warning/40 p-3 text-sm" data-testid="report-evidence">
                      <p className="text-xs font-medium text-muted-foreground">{t("evidence")}</p>
                      <p className="whitespace-pre-line break-words">{r.evidence}</p>
                    </div>
                  )}
                  <div className="rounded-md border border-border bg-background/40 p-3 text-sm">
                    {tg ? (
                      <div className="space-y-1">
                        <p className="whitespace-pre-line break-words" data-testid="report-target-text">{truncate(tg.text, 400)}</p>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          {author && (
                            <Link href={`/u/${author.username}`} className="hover:text-foreground">
                              {`@${author.username}`}
                            </Link>
                          )}
                          <Link href={tg.href} className="inline-flex items-center gap-1 hover:text-foreground">
                            <ExternalLink className="size-3" aria-hidden />
                            {t("open")}
                          </Link>
                        </div>
                      </div>
                    ) : r.profile ? (
                      <div className="space-y-1">
                        <Link href={`/u/${r.profile.username}`} className="font-medium hover:underline">{`@${r.profile.username}`}</Link>
                        {r.profile.display_name && <p>{r.profile.display_name}</p>}
                        {r.profile.bio && <p className="text-muted-foreground">{truncate(r.profile.bio, 300)}</p>}
                      </div>
                    ) : (
                      <p className="text-muted-foreground">{t("targetGone")}</p>
                    )}
                  </div>
                  {status === "open" && tg && <ModerationControls type={tg.type} id={tg.id} hidden={tg.hidden} />}
                  {status === "open" && author && (
                    <details className="text-sm">
                      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">{t("authorActions", { user: author.username })}</summary>
                      <div className="mt-2">
                        <UserControls userId={author.id} username={author.username} banned={banned.has(author.id)} role={roleOf.get(author.id) ?? null} viewerRole={ctx.role} isSelf={author.id === ctx.user.id} />
                      </div>
                    </details>
                  )}
                  {r.status !== "open" && (
                    <p className="text-xs text-muted-foreground">
                      {t("handled", { date: formatDateTime(r.handled_at, locale) })}
                      {r.resolution ? ` · ${r.resolution}` : ""}
                    </p>
                  )}
                  <ReportStatusControls reportId={r.id} status={r.status} />
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <Pager pathname="/admin/reports" query={{ status }} page={page} hasMore={hasMore} />
    </>
  );
}
