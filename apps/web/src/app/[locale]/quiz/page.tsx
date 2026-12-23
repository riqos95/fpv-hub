import { withSeo } from "@/lib/seo";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/og/meta";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SectionMessages } from "@/i18n/section-messages";
import { QuizPage } from "@/modules/quiz/quiz-page";

// Pytania w plikach tłumaczeń, losowanie w przeglądarce: strona statyczna, bez bazy danych.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("quiz");
  return withSeo("quiz", await pageMeta({ title: t("title"), description: t("subtitle") }));
}

export default async function Page({ params }: PageProps<"/[locale]/quiz">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  return (
    <SectionMessages namespace="quiz">
      <QuizPage />
    </SectionMessages>
  );
}
