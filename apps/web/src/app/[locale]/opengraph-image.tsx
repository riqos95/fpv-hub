import type { Locale } from "@fpv/i18n";
import { getTranslations } from "next-intl/server";
import { OG_CONTENT_TYPE, OG_SIZE, ogCard, ogHost } from "@/lib/og/card";
import { getSiteUrl } from "@/lib/supabase/env";

// Domyślny podgląd linku dla stron bez własnego obrazka.
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "FPV HUB";

export default async function Image({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale: locale as Locale, namespace: "app" });
  const m = await getTranslations({ locale: locale as Locale, namespace: "modules" });
  return ogCard({
    site: t("name"),
    title: t("tagline"),
    subtitle: t("description"),
    chips: [m("builds.title"), m("components.title"), m("techlab.title"), m("cheatsheet.title"), m("quiz.title")],
    host: ogHost(getSiteUrl()),
  });
}
