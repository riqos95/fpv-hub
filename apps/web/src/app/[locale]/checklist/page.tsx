import { withSeo } from "@/lib/seo";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/og/meta";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChecklistPage } from "@/modules/checklist/checklist-page";

// Własne punkty zalogowanej osoby: renderowanie na żądanie.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("checklist");
  return withSeo("checklist", await pageMeta({ title: t("title"), description: t("subtitle"), defaultImage: true }));
}

export default async function Page({ params }: PageProps<"/[locale]/checklist">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  return <ChecklistPage />;
}
