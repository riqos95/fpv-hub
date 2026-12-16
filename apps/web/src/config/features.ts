import { resolveEnabledLocales } from "@fpv/i18n";

/** Flagi funkcji. Wartości z env są wkompilowane podczas buildu. */
export const features = {
  enabledLocales: resolveEnabledLocales(process.env.NEXT_PUBLIC_ENABLED_LOCALES),
} as const;
