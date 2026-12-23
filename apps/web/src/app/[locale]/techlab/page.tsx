import { withSeo } from "@/lib/seo";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/og/meta";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SectionMessages } from "@/i18n/section-messages";
import { TechlabPage } from "@/modules/techlab/techlab-page";

// Kalkulatory liczą w przeglądarce: strona statyczna (bez zapytań do bazy przy wejściu).
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("techlab");
  return withSeo("techlab", await pageMeta({ title: t("title"), description: t("subtitle"), defaultImage: true }));
}

export default async function Page({ params }: PageProps<"/[locale]/techlab">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  return (
    <SectionMessages namespace="techlab">
      <TechlabPage />
    </SectionMessages>
  );
}
