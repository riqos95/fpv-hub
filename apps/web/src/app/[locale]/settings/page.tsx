import type { Locale } from "@fpv/i18n";
import { redirect } from "@/i18n/navigation";

export default async function SettingsIndex({ params }: PageProps<"/[locale]/settings">) {
  const { locale } = await params;
  redirect({ href: "/settings/profile", locale: locale as Locale });
}
