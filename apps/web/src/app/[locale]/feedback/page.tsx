import { sanitizeFeedbackPath } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { FeedbackForm } from "@/modules/feedback/feedback-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("feedback");
  return { title: t("title"), description: t("subtitle"), robots: { index: false } };
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/feedback">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const { from } = await searchParams;
  const t = await getTranslations("feedback");
  // Tylko ścieżka w obrębie serwisu (bez adresów zewnętrznych); nie samo /feedback.
  const path = sanitizeFeedbackPath(Array.isArray(from) ? from[0] : from);
  const source = path && !/^\/(pl|en)\/feedback(\/|$)/.test(path) ? path : null;
  return (
    <div className="animate-fade-up mx-auto max-w-2xl space-y-6" data-testid="feedback-page">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </header>
      <Card className="p-5 md:p-6">
        <FeedbackForm from={source} />
      </Card>
    </div>
  );
}
