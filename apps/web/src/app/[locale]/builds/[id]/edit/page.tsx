import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { BuildEditorPage } from "@/modules/builds/editor-page";
import { loadBuild } from "../load";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builds.editor");
  return { title: t("titleEdit"), robots: { index: false } };
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/builds/[id]/edit">) {
  const { locale, id } = await params;
  setRequestLocale(locale as Locale);
  const env = getSupabaseEnv();
  if (!env) notFound();
  const { user } = await getCurrentUser();
  if (!user) redirect({ href: { pathname: "/auth/login", query: { next: `/builds/${id}/edit` } }, locale: locale as Locale });
  const build = await loadBuild(id);
  // Edycja tylko przez autora (baza i tak odrzuci cudze zmiany przez RLS).
  if (!build || build.author_id !== user?.id) notFound();
  const sp = await searchParams;
  return <BuildEditorPage build={build} supabaseUrl={env.url} copied={sp.copied === "1"} />;
}
