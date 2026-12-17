import type { Locale } from "@fpv/i18n";
import { partKeySpec } from "@fpv/core";
import { categoryName, getComponent } from "@fpv/db";
import { getTranslations } from "next-intl/server";
import { OG_CONTENT_TYPE, OG_SIZE, ogCard, ogHost, svgDataUri } from "@/lib/og/card";
import { getSiteUrl } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";
import { PART_ART_ACCENT, partArtNode } from "@/modules/catalog/part-art";

export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const alt = "FPV HUB";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Podgląd części: własna ilustracja typu (bez zdjęć producentów), tylko części zatwierdzone (klient anon).
export default async function Image({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const t = await getTranslations({ locale: locale as Locale });
  const host = ogHost(getSiteUrl());
  const db = createPublicClient();
  const c = db && UUID.test(id) ? await getComponent(db, id).catch(() => null) : null;
  const slug = c?.category?.slug ?? null;
  const art = svgDataUri(partArtNode(slug), "0 0 160 120", PART_ART_ACCENT);

  if (!c) return ogCard({ site: t("app.name"), kicker: t("og.component"), title: t("modules.components.title"), art, host });

  const key = partKeySpec(slug, c.specs, locale, { compass: t("catalog.thumb.compass"), analog: t("catalog.thumb.analog") });
  return ogCard({
    site: t("app.name"),
    kicker: categoryName(c.category, locale) || t("og.component"),
    title: c.name,
    subtitle: c.manufacturer,
    chips: [key, c.verified ? t("catalog.verified") : null],
    art,
    host,
  });
}
