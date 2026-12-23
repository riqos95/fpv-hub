import { withSeo } from "@/lib/seo";
import { parseComponentFilters } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { ComponentsListPage } from "@/modules/catalog/list-page";
import { ModulePlaceholderPage } from "@/modules/shared/module-placeholder";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catalog");
  return withSeo("components", { title: t("title"), description: t("subtitle") });
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/components">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  if (!isSupabaseConfigured()) return <ModulePlaceholderPage id="components" params={params} />;
  return <ComponentsListPage filters={parseComponentFilters(await searchParams)} />;
}
