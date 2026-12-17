import type { Locale } from "@fpv/i18n";
import { QUIZ_BANK_A1A3, QUIZ_BANK_A2, QUIZ_MODE_IDS } from "@fpv/core";
import { getTranslations } from "next-intl/server";
import { OG_CONTENT_TYPE, OG_SIZE, ogCard, ogHost } from "@/lib/og/card";
import { getSiteUrl } from "@/lib/supabase/env";

export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "FPV HUB";

export default async function Image({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const app = await getTranslations({ locale: locale as Locale, namespace: "app" });
  const t = await getTranslations({ locale: locale as Locale, namespace: "quiz" });
  const og = await getTranslations({ locale: locale as Locale, namespace: "og" });
  return ogCard({
    site: app("name"),
    kicker: t("title"),
    title: og("quizTitle"),
    subtitle: og("quizSubtitle", { count: QUIZ_BANK_A1A3.length + QUIZ_BANK_A2.length }),
    chips: QUIZ_MODE_IDS.map((m) => t(`modes.${m}.title`)),
    host: ogHost(getSiteUrl()),
  });
}
