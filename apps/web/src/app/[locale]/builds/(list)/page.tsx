import { withSeo } from "@/lib/seo";
import { parseBuildFilters } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { BuildsListPage } from "@/modules/builds/list-page";
import { ModulePlaceholderPage } from "@/modules/shared/module-placeholder";

// Filtry w adresie i szkice autora: renderowanie na żądanie.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builds");
  return withSeo("builds", { title: t("title"), description: t("subtitle") });
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/builds">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  if (!isSupabaseConfigured()) return <ModulePlaceholderPage id="builds" params={params} />;
  return <BuildsListPage filters={parseBuildFilters(await searchParams)} />;
}
