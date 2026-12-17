/**
 * Wspólna konfiguracja języków. Nowy język = dodanie kodu tutaj
 * + plik `apps/web/messages/<kod>.json`. Włączenie języka steruje flaga
 * środowiskowa (NEXT_PUBLIC_ENABLED_LOCALES), bez zmian w kodzie.
 */
export const ALL_LOCALES = ["pl", "en"] as const;
export type Locale = (typeof ALL_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "pl";

export function isLocale(value: string): value is Locale {
  return (ALL_LOCALES as readonly string[]).includes(value);
}

/**
 * Zwraca listę aktywnych języków na podstawie flagi (np. "pl" albo "pl,en").
 * Język domyślny jest zawsze aktywny i zawsze pierwszy.
 */
export function resolveEnabledLocales(flag: string | undefined): Locale[] {
  const requested = (flag ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(isLocale);
  const set = new Set<Locale>([DEFAULT_LOCALE, ...requested]);
  return [...set];
}

type Json = { [key: string]: Json } | Json[] | string;

/** Spłaszcza drzewo komunikatów do listy kluczy "a.b.c" (do testów spójności). */
export function flattenKeys(obj: Json, prefix = ""): string[] {
  if (typeof obj === "string") return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => flattenKeys(v, prefix ? `${prefix}.${k}` : k));
}
