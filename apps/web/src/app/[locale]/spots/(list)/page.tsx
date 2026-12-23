import { withSeo } from "@/lib/seo";
import { parseSpotParams } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ModulePlaceholderPage } from "@/modules/shared/module-placeholder";
import { SpotsListPage } from "@/modules/spots/list-page";

// Filtry w adresie: renderowanie na żądanie.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("spots");
  return withSeo("spots", { title: t("title"), description: t("subtitle") });
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/spots">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  if (!isSupabaseConfigured()) return <ModulePlaceholderPage id="spots" params={params} />;
  return <SpotsListPage filters={parseSpotParams(await searchParams)} />;
}
