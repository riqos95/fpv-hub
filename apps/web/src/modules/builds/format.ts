/** Kwota w złotych do wyświetlenia (orientacyjna, bez groszy, gdy są zerowe). */
export function formatPln(value: number | string | null | undefined, locale: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "PLN",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n);
}

/** Średnia ocen (np. 4,5) w formacie języka interfejsu. */
export function formatRating(value: number | string | null | undefined, locale: string): string | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(n) : null;
}

export function toNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
