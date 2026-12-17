import type { Locale } from "@fpv/i18n";
import { getComponent } from "@fpv/db";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ComponentEditPage } from "@/modules/admin/component-pages";
import { requireAdmin } from "@/modules/admin/server";

export default async function Page({ params }: PageProps<"/[locale]/admin/components/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, `/admin/components/${id}`, { ownerOnly: true });
  if (!ctx) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const component = await getComponent(ctx.supabase, id);
  if (!component) notFound();
  return <ComponentEditPage ctx={ctx.supabase} component={component} />;
}
