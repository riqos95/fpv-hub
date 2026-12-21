import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PushManager } from "@/modules/settings/push-manager";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("notifications"), robots: { index: false } };
}

export default async function NotificationSettingsPage({ params }: PageProps<"/[locale]/settings/notifications">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("push");
  return (
    <Card>
      <CardHeader className="flex-col items-start">
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <PushManager />
      </CardContent>
    </Card>
  );
}
