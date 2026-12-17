import type { Locale } from "@fpv/i18n";
import { getTranslations } from "next-intl/server";
import { OG_CONTENT_TYPE, OG_SIZE, ogCard, ogHost } from "@/lib/og/card";
import { getSiteUrl } from "@/lib/supabase/env";

export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "FPV HUB";

export default async function Image({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const app = await getTranslations({ locale: locale as Locale, namespace: "app" });
  const t = await getTranslations({ locale: locale as Locale, namespace: "cheatsheet" });
  const og = await getTranslations({ locale: locale as Locale, namespace: "og" });
  return ogCard({
    site: app("name"),
    kicker: t("title"),
    title: og("cheatsheetTitle"),
    subtitle: og("cheatsheetSubtitle"),
    chips: [t("limits.items.height.value"), t("jump.subcategories"), t("jump.zones"), t("jump.duties")],
    host: ogHost(getSiteUrl()),
  });
}
