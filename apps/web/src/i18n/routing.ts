import { defineRouting } from "next-intl/routing";
import { DEFAULT_LOCALE } from "@fpv/i18n";
import { features } from "@/config/features";

export const routing = defineRouting({
  locales: features.enabledLocales,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "always",
});
