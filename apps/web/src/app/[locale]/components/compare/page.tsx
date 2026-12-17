import { COMPONENT_LIMITS, parseIdList } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import { getComponentsForCompare } from "@fpv/db";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ComponentsComparePage } from "@/modules/builds/compare-page";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catalog.compare");
  return { title: t("title"), robots: { index: false } };
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/components/compare">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const supabase = await createClient();
  if (!supabase) notFound();
  const ids = parseIdList((await searchParams).ids, COMPONENT_LIMITS.compareMax);
  const components = await getComponentsForCompare(supabase, ids);
  return <ComponentsComparePage components={components} />;
}
