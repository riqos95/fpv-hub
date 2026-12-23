import { withSeo } from "@/lib/seo";
import { parseKnowledgeParams } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { KnowledgeListPage } from "@/modules/knowledge/list-page";
import { ModulePlaceholderPage } from "@/modules/shared/module-placeholder";

// Wyszukiwarka i filtry w adresie, szkice dla redakcji: renderowanie na żądanie.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("knowledge");
  return withSeo("knowledge", { title: t("title"), description: t("subtitle") });
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/knowledge">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  if (!isSupabaseConfigured()) return <ModulePlaceholderPage id="knowledge" params={params} />;
  return <KnowledgeListPage filters={parseKnowledgeParams(await searchParams)} />;
}
