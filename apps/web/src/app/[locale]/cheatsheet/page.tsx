import { withSeo } from "@/lib/seo";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/og/meta";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CheatsheetPage } from "@/modules/cheatsheet/cheatsheet-page";

// Treść stała (z plików tłumaczeń): strona statyczna, bez zapytań do bazy.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("cheatsheet");
  return withSeo("cheatsheet", await pageMeta({ title: t("title"), description: t("subtitle") }));
}

export default async function Page({ params }: PageProps<"/[locale]/cheatsheet">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  return <CheatsheetPage />;
}
