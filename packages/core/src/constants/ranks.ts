/**
 * Rangi za aktywność: ozdoba profilu, bez uprawnień. Punkty liczy wyłącznie baza
 * (migracja 20261230100000_ranks.sql); te same progi i wartości służą tu do wyświetlania.
 */
export const RANKS = [
  { key: "recruit", min: 0 },
  { key: "airman", min: 20 },
  { key: "corporal", min: 60 },
  { key: "sergeant", min: 150 },
  { key: "warrant", min: 300 },
  { key: "lieutenant", min: 600 },
  { key: "captain", min: 1000 },
  { key: "major", min: 2000 },
  { key: "colonel", min: 4000 },
  { key: "general", min: 8000 },
] as const;
export type RankKey = (typeof RANKS)[number]["key"];

export const RANK_POINTS = { build: 15, spot: 10, post: 5, comment: 2, highRating: 5, reaction: 3 } as const;
/** Dzienne limity: własne treści i uznanie innych. */
export const RANK_DAILY_LIMITS = { own: 50, received: 60 } as const;

export type RankProgress = {
  level: number;
  key: RankKey;
  /** Następna ranga i brakujące punkty; null na najwyższej. */
  next: { key: RankKey; missing: number } | null;
  /** Postęp do następnej rangi, 0–100. */
  percent: number;
};

export function rankProgress(points: number): RankProgress {
  const p = Number.isFinite(points) ? Math.max(0, points) : 0;
  const level = RANKS.filter((r) => p >= r.min).length - 1;
  const current = RANKS[level]!;
  const next = RANKS[level + 1];
  return {
    level,
    key: current.key,
    next: next ? { key: next.key, missing: next.min - p } : null,
    percent: next ? Math.floor(((p - current.min) / (next.min - current.min)) * 100) : 100,
  };
}

/** Ranga z powiadomienia o awansie („rank_3”). */
export function rankFromDetail(detail: string | null): RankKey {
  const level = Number(/^rank_(\d)$/.exec(detail ?? "")?.[1] ?? 0);
  return RANKS[level]?.key ?? "recruit";
}
