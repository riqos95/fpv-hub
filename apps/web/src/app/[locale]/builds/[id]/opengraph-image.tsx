import type { Locale } from "@fpv/i18n";
import { estimateBuildCost } from "@fpv/core";
import { getBuild } from "@fpv/db";
import { getTranslations } from "next-intl/server";
import { OG_CONTENT_TYPE, OG_SIZE, ogCard, ogHost, svgDataUri } from "@/lib/og/card";
import { getSiteUrl } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";
import { formatPln, formatRating, toNumber } from "@/modules/builds/format";
import { PART_ART_ACCENT, partArtNode } from "@/modules/catalog/part-art";

export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "FPV HUB";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Podgląd buildu: tylko dane publiczne (klient anon – szkice i ukryte buildy dają kartę ogólną).
export default async function Image({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const t = await getTranslations({ locale: locale as Locale });
  const host = ogHost(getSiteUrl());
  const db = createPublicClient();
  const build = db && UUID.test(id) ? await getBuild(db, id).catch(() => null) : null;
  const art = svgDataUri(partArtNode("frames"), "0 0 160 120", PART_ART_ACCENT);

  if (!build) return ogCard({ site: t("app.name"), kicker: t("og.build"), title: t("modules.builds.title"), art, host });

  const estimate = estimateBuildCost(
    build.parts.map((p) => ({ quantity: p.quantity, pricePln: toNumber(p.price_pln), catalogPricePln: toNumber(p.component?.price_pln) })),
  );
  const cost = formatPln(build.est_cost_pln ?? (estimate.total || null), locale);
  const rating = formatRating(build.rating_avg, locale);
  const author = build.author?.display_name ?? build.author?.username;
  return ogCard({
    site: t("app.name"),
    kicker: t("og.build"),
    title: build.name,
    subtitle: author ? t("og.author", { name: author }) : null,
    chips: [
      t(`domain.droneCategory.${build.category as "5inch"}`),
      build.video_system ? t(`domain.video.${build.video_system as "analog"}`) : null,
      build.weight_g ? t("og.weight", { grams: build.weight_g }) : null,
      cost ? t("og.cost", { cost }) : null,
      rating ? t("og.rating", { rating }) : null,
    ],
    art,
    host,
  });
}
