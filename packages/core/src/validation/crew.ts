/** Najdłuższa notatka „Szukam ekipy” (ten sam limit w bazie). */
export const CREW_NOTE_MAX = 200;
/** Promień wyszukiwania w km. */
export const CREW_RADII = [25, 50, 100] as const;

/** Nazwa miejscowości do wyszukiwania: małe litery, bez polskich znaków i łączników (kolumna `cities.search`). */
export function normalizeCity(value: string): string {
  return value
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Promień z adresu strony; "all" = cała Polska (null), domyślnie 50 km. */
export function parseCrewRadius(value: unknown): number | null {
  if (value === "all") return null;
  return CREW_RADII.find((r) => String(r) === value) ?? 50;
}
