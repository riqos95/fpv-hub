import type { Locale } from "@fpv/i18n";
import { setRequestLocale } from "next-intl/server";
import { DashboardPage } from "@/modules/dashboard/dashboard-page";

export default async function Page({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  return <DashboardPage />;
}
