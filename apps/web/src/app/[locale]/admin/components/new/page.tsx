import type { Locale } from "@fpv/i18n";
import { setRequestLocale } from "next-intl/server";
import { ComponentEditPage } from "@/modules/admin/component-pages";
import { requireAdmin } from "@/modules/admin/server";

export default async function Page({ params }: PageProps<"/[locale]/admin/components/new">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin/components/new", { ownerOnly: true });
  if (!ctx) return null;
  return <ComponentEditPage ctx={ctx.supabase} component={null} />;
}
