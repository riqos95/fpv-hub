import type messages from "../messages/pl.json";
import type { Locale } from "@fpv/i18n";

declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}
