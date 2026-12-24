import type { Messages } from "next-intl";

/**
 * Duże działy tekstów potrzebne w przeglądarce tylko w swoich sekcjach. Nie wysyłamy ich z każdą
 * stroną; sekcja dokłada je przez <SectionMessages>. Pilnuje tego client-messages.test.ts.
 */
export const SECTION_NAMESPACES = ["quiz", "admin", "techlab", "cheatsheet"] as const;
export type SectionNamespace = (typeof SECTION_NAMESPACES)[number];

/** Teksty wspólne dla wszystkich stron (dla komponentów klienckich). */
export function sharedMessages(all: Messages): Partial<Messages> {
  return Object.fromEntries(Object.entries(all).filter(([k]) => k !== "seo" && k !== "backup" && !(SECTION_NAMESPACES as readonly string[]).includes(k)));
}
