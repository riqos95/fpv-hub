import type { VisitStats } from "@fpv/db";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";

const SOURCES = ["direct", "app", "tiktok", "instagram", "facebook", "youtube", "discord", "search", "other"] as const;
const PAGES = ["home", "register", "community", "builds", "components", "techlab", "knowledge", "spots", "u", "ranks", "quiz", "checklist", "cheatsheet", "install", "other"] as const;

function Bars({ rows, locale }: { rows: { key: string; label: string; total: number }[]; locale: string }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  const nf = new Intl.NumberFormat(locale);
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="space-y-1 text-sm">
          <div className="flex justify-between gap-3">
            <span>{r.label}</span>
            <span className="tabular-nums text-muted-foreground">{nf.format(r.total)}</span>
          </div>
          <div className="h-1.5 rounded-r bg-accent" style={{ width: `${(r.total / max) * 100}%` }} aria-hidden />
        </li>
      ))}
    </ul>
  );
}

export async function VisitStatsView({ stats, locale }: { stats: VisitStats; locale: string }) {
  const t = await getTranslations("admin.visits");
  const nf = new Intl.NumberFormat(locale);
  const { days } = stats;
  const sum = (n: number, key: "visitors" | "views" | "signups") => days.slice(-n).reduce((a, d) => a + d[key], 0);
  const tiles = [
    { key: "today", n: sum(1, "visitors"), views: sum(1, "views") },
    { key: "yesterday", n: days.at(-2)?.visitors ?? 0, views: days.at(-2)?.views ?? 0 },
    { key: "week", n: sum(7, "visitors"), views: sum(7, "views") },
    { key: "month", n: sum(30, "visitors"), views: sum(30, "views") },
  ] as const;
  const max = Math.max(1, ...days.map((d) => d.visitors));
  // Data bez godziny: południe UTC, żeby strefa czasowa nie przesunęła dnia.
  const date = (d: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
  const label = (list: readonly string[], key: string) => (list.includes(key) ? key : "other");

  return (
    <div className="space-y-6" data-testid="visit-stats">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {tiles.map((s) => (
          <Card key={s.key} className="p-4">
            <p className="text-xs text-muted-foreground">{t(`tiles.${s.key}`)}</p>
            <p className="mt-1 text-3xl font-semibold" data-testid={`visits-${s.key}`}>
              {nf.format(s.n)}
            </p>
            <p className="text-xs text-muted-foreground">{t("views", { count: s.views })}</p>
          </Card>
        ))}
      </div>
      {!stats.since ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">{t("empty")}</Card>
      ) : (
        <>
          <Card className="space-y-4 p-5">
            <div className="space-y-1">
              <h3 className="font-semibold">{t("chart")}</h3>
              <p className="text-sm text-muted-foreground">{t("signups", { signups: sum(30, "signups") })}</p>
            </div>
            <div role="img" aria-label={t("chartLabel", { max })}>
              <div className="flex h-40 items-end gap-0.5 border-b border-border">
                {days.map((d) => (
                  <div key={d.day} title={t("tooltip", { date: date(d.day), count: d.visitors, views: d.views })} className="group flex h-full flex-1 items-end justify-center">
                    <div className="relative w-full max-w-6 rounded-t bg-accent group-hover:opacity-80" style={{ height: `${(d.visitors / max) * 85}%` }}>
                      {d.visitors === max && days.findIndex((x) => x.visitors === max) === days.indexOf(d) && (
                        <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs tabular-nums">{nf.format(max)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-1.5 flex justify-between text-xs text-muted-foreground">
                <span>{date(days[0]!.day)}</span>
                <span>{t("tiles.today")}</span>
              </div>
            </div>
            <details>
              <summary className="cursor-pointer text-sm text-accent">{t("table")}</summary>
              <table className="mt-3 w-full text-sm" data-testid="visits-table">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="py-1.5 font-medium">{t("columns.day")}</th>
                    <th className="py-1.5 text-right font-medium">{t("columns.visitors")}</th>
                    <th className="py-1.5 text-right font-medium">{t("columns.views")}</th>
                    <th className="py-1.5 text-right font-medium">{t("columns.signups")}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...days]
                    .reverse()
                    .filter((d) => d.day >= stats.since!)
                    .map((d) => (
                      <tr key={d.day} className="border-t border-border tabular-nums">
                        <td className="py-1.5">{date(d.day)}</td>
                        <td className="py-1.5 text-right">{nf.format(d.visitors)}</td>
                        <td className="py-1.5 text-right">{nf.format(d.views)}</td>
                        <td className="py-1.5 text-right">{nf.format(d.signups)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </details>
          </Card>
          <div className="grid gap-6 xl:grid-cols-2">
            <Card className="space-y-4 p-5">
              <h3 className="font-semibold">{t("sourcesTitle")}</h3>
              <Bars locale={locale} rows={stats.sources.map((s) => ({ ...s, label: t(`sources.${label(SOURCES, s.key) as "other"}`) }))} />
            </Card>
            <Card className="space-y-4 p-5">
              <h3 className="font-semibold">{t("pagesTitle")}</h3>
              <Bars locale={locale} rows={stats.pages.map((s) => ({ ...s, label: t(`pages.${label(PAGES, s.key) as "other"}`) }))} />
            </Card>
          </div>
        </>
      )}
      <p className="text-xs text-muted-foreground">{t("note")}</p>
    </div>
  );
}
