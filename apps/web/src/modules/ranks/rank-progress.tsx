import { rankProgress } from "@fpv/core";
import { useTranslations } from "next-intl";
import { RankIcon } from "./rank-badge";

/** Ranga, punkty i droga do następnej rangi. */
export function RankProgressBar({ points }: { points: number }) {
  const t = useTranslations("ranks");
  const { level, key, next, percent } = rankProgress(points);
  const text = next ? t("next", { name: t(`names.${next.key}`), count: next.missing }) : t("top");
  return (
    <div className="space-y-2" data-testid="rank-progress" data-points={points}>
      <div className="flex items-center gap-3">
        <RankIcon level={level} className="size-9" />
        <div>
          <p className="font-semibold">{t(`names.${key}`)}</p>
          <p className="text-sm text-muted-foreground">{t("points", { count: points })}</p>
        </div>
      </div>
      <div role="progressbar" aria-label={text} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-xs text-muted-foreground">{text}</p>
    </div>
  );
}
