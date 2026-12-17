import type { Locale } from "@fpv/i18n";
import { readingMinutes } from "@fpv/core";
import { categoryName, getArticleBySlug } from "@fpv/db";
import { getTranslations } from "next-intl/server";
import { OG_CONTENT_TYPE, OG_SIZE, ogCard, ogHost } from "@/lib/og/card";
import { getSiteUrl } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";

export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "FPV HUB";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export default async function Image({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale: locale as Locale });
  const host = ogHost(getSiteUrl());
  const db = createPublicClient();
  const a = db && SLUG.test(slug) && slug.length <= 100 ? await getArticleBySlug(db, slug).catch(() => null) : null;
  if (!a) return ogCard({ site: t("app.name"), kicker: t("modules.knowledge.title"), title: t("modules.knowledge.description"), host });
  return ogCard({
    site: t("app.name"),
    kicker: categoryName(a.category, locale) || t("modules.knowledge.title"),
    title: a.title,
    subtitle: a.excerpt,
    chips: [t(`knowledge.levels.${a.level as "beginner"}`), t("knowledge.readingTime", { minutes: readingMinutes(a.body) })],
    host,
  });
}
