import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { SpotEditorPage } from "@/modules/spots/editor-page";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("spots.editor");
  return { title: t("titleNew"), robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/spots/new">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const env = getSupabaseEnv();
  if (!env) notFound();
  const { user } = await getCurrentUser();
  if (!user) redirect({ href: { pathname: "/auth/login", query: { next: "/spots/new" } }, locale: locale as Locale });
  return <SpotEditorPage spot={null} location={null} supabaseUrl={env.url} />;
}
