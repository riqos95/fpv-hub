import { type FeedbackStatus, listFeedback } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { FeedbackControls } from "@/modules/admin/controls";
import { requireAdmin } from "@/modules/admin/server";
import { AdminHeader, Empty, formatDateTime } from "@/modules/admin/ui";
import { Pill } from "@/modules/builds/ui";
import { UserText } from "@/modules/community/post-parts";

const KIND_VARIANT = { idea: "default", bug: "danger", other: "muted" } as const;

/** Uwagi od użytkowników (moderator i owner z MFA). Odczyt i każdą zmianę sprawdza baza. */
export default async function Page({ params, searchParams }: PageProps<"/[locale]/admin/feedback">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin/feedback");
  if (!ctx) return null;
  const { status: rawStatus } = await searchParams;
  const status: FeedbackStatus = rawStatus === "done" ? "done" : "new";
  const t = await getTranslations("admin.feedback");
  const tk = await getTranslations("feedback.kinds");
  const items = await listFeedback(ctx.supabase, status);

  return (
    <>
      <AdminHeader title={t("title")} description={t("description")} />
      <div className="flex flex-wrap gap-2">
        <Pill href="/admin/feedback" active={status === "new"}>
          {t("tabNew")}
        </Pill>
        <Pill href={{ pathname: "/admin/feedback", query: { status: "done" } }} active={status === "done"}>
          {t("tabDone")}
        </Pill>
      </div>
      {items.length === 0 ? (
        <Empty>{status === "new" ? t("emptyNew") : t("emptyDone")}</Empty>
      ) : (
        <ul className="space-y-3" data-testid="feedback-list">
          {items.map((f) => (
            <li key={f.id}>
              <Card className="space-y-3 p-4" data-testid="feedback-item">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant={KIND_VARIANT[f.kind as keyof typeof KIND_VARIANT] ?? "muted"}>{tk(f.kind as "idea")}</Badge>
                  {f.author ? (
                    <Link href={`/u/${f.author.username}`} className="hover:text-foreground">{`@${f.author.username}`}</Link>
                  ) : (
                    <span>{t("guest")}</span>
                  )}
                  <span>{formatDateTime(f.created_at, locale)}</span>
                  {f.page_path && (
                    <a href={f.page_path} className="break-all text-accent hover:underline" data-testid="feedback-page-link">
                      {f.page_path}
                    </a>
                  )}
                </div>
                <UserText text={f.body} className="text-sm" />
                {f.status === "done" && f.handled_at && (
                  <p className="text-xs text-muted-foreground">{t("handledAt", { date: formatDateTime(f.handled_at, locale) })}</p>
                )}
                <FeedbackControls feedbackId={f.id} status={f.status} />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
