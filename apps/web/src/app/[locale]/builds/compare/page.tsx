import { BUILD_LIMITS, parseIdList } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import { getBuildsForCompare } from "@fpv/db";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BuildsComparePage } from "@/modules/builds/compare-page";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builds.compare");
  return { title: t("title"), robots: { index: false } };
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/builds/compare">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const supabase = await createClient();
  if (!supabase) notFound();
  const ids = parseIdList((await searchParams).ids, BUILD_LIMITS.compareMax);
  const builds = await getBuildsForCompare(supabase, ids);
  return <BuildsComparePage builds={builds} />;
}
