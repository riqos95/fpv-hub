import { rankProgress } from "@fpv/core";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** Wzór odznaki dla każdego poziomu (własny, nie kopiuje oznaczeń żadnej armii). */
const INSIGNIA: readonly { chevrons: number; stars: number; bar: boolean }[] = [
  { chevrons: 0, stars: 0, bar: false },
  { chevrons: 1, stars: 0, bar: false },
  { chevrons: 2, stars: 0, bar: false },
  { chevrons: 3, stars: 0, bar: false },
  { chevrons: 1, stars: 1, bar: false },
  { chevrons: 0, stars: 2, bar: false },
  { chevrons: 0, stars: 3, bar: false },
  { chevrons: 0, stars: 1, bar: true },
  { chevrons: 0, stars: 2, bar: true },
  { chevrons: 0, stars: 3, bar: true },
];
const STAR = "M0-2.6.76-.8 2.6-.7 1.2.5 1.6 2.3 0 1.3-1.6 2.3-1.2.5-2.6-.7-.76-.8Z";
/** Położenie gwiazdek (x) przy 1, 2 i 3 sztukach. */
const STAR_X = [[], [12], [8.7, 15.3], [6.2, 12, 17.8]] as const;

export function RankIcon({ level, className }: { level: number; className?: string }) {
  const { chevrons, stars, bar } = INSIGNIA[level] ?? INSIGNIA[0]!;
  const color = level === 0 ? "text-muted-foreground" : level < 5 ? "text-accent" : "text-warning";
  // Szewrony układamy od dołu; gwiazdka chorążego jest nad szewronem.
  const starY = chevrons ? 7.5 : bar ? 9.5 : 11.5;
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-4 shrink-0", color, className)} fill="none">
      <rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="currentColor" fillOpacity={0.14} stroke="currentColor" strokeWidth={1.2} strokeOpacity={0.6} />
      {level === 0 && <path d="M8 12h8" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />}
      {Array.from({ length: chevrons }, (_, i) => {
        const y = (chevrons === 1 ? (stars ? 16.5 : 13.5) : chevrons === 2 ? 15.2 : 17) - i * 4;
        return <path key={i} d={`M6.5 ${y}l5.5-3.4 5.5 3.4`} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />;
      })}
      {STAR_X[stars]!.map((x) => (
        <path key={x} d={STAR} transform={`translate(${x} ${starY}) scale(1.15)`} fill="currentColor" />
      ))}
      {bar && <path d="M6.5 17h11" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />}
    </svg>
  );
}

/** Odznaka przy nicku; `label` pokazuje też nazwę rangi. */
export function RankBadge({ points, label = false, className }: { points: number; label?: boolean; className?: string }) {
  const t = useTranslations("ranks");
  const { level, key } = rankProgress(points);
  const name = t(`names.${key}`);
  const title = t("badge", { name });
  return (
    <span title={title} data-testid="rank-badge" data-rank={key} className={cn("inline-flex shrink-0 items-center gap-1.5 text-sm", className)}>
      <RankIcon level={level} />
      {label ? <span className="font-medium">{name}</span> : <span className="sr-only">{title}</span>}
    </span>
  );
}
