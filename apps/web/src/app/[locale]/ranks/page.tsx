import { RANK_DAILY_LIMITS, RANK_POINTS, RANKS } from "@fpv/core";
import { getProfileById } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { pageMeta } from "@/lib/og/meta";
import { getCurrentUser } from "@/lib/supabase/server";
import { RankIcon } from "@/modules/ranks/rank-badge";
import { RankProgressBar } from "@/modules/ranks/rank-progress";

// Pokazuje rangę zalogowanej osoby.
export const dynamic = "force-dynamic";

const RULES = ["build", "spot", "post", "comment", "highRating", "reaction"] as const satisfies readonly (keyof typeof RANK_POINTS)[];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ranks");
  return pageMeta({ title: t("title"), description: t("subtitle"), defaultImage: true });
}

export default async function RanksPage({ params }: PageProps<"/[locale]/ranks">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("ranks");
  const { supabase, user } = await getCurrentUser();
  const profile = supabase && user ? await getProfileById(supabase, user.id) : null;
  return (
    <div className="animate-fade-up mx-auto max-w-2xl space-y-6" data-testid="ranks-page">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </header>
      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">{t("yours")}</h2>
        {profile ? (
          <RankProgressBar points={profile.points} />
        ) : (
          <Link href={{ pathname: "/auth/login", query: { next: "/ranks" } }} className="text-sm text-accent hover:underline">
            {t("login")}
          </Link>
        )}
      </Card>
      <Card className="p-5">
        <ol className="divide-y divide-border" data-testid="rank-list">
          {RANKS.map((r, level) => (
            <li key={r.key} className="flex items-center gap-3 py-2.5">
              <RankIcon level={level} className="size-8" />
              <span className="flex-1 font-medium">{t(`names.${r.key}`)}</span>
              <span className="text-sm tabular-nums text-muted-foreground">{t("from", { count: r.min })}</span>
            </li>
          ))}
        </ol>
      </Card>
      <Card className="space-y-4 p-5">
        <h2 className="font-semibold">{t("how")}</h2>
        <ul className="divide-y divide-border text-sm">
          {RULES.map((k) => (
            <li key={k} className="flex justify-between gap-3 py-2">
              <span>{t(`rules.${k}`)}</span>
              <span className="font-semibold tabular-nums text-accent">{`+${RANK_POINTS[k]}`}</span>
            </li>
          ))}
        </ul>
        <ul className="list-disc space-y-1 pl-4 text-sm text-muted-foreground">
          <li>{t("notes.limits", RANK_DAILY_LIMITS)}</li>
          <li>{t("notes.removed")}</li>
          <li>{t("notes.copies")}</li>
          <li>{t("notes.flights")}</li>
        </ul>
      </Card>
    </div>
  );
}
