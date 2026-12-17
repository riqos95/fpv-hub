import { getSpotExactLocation } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { SpotEditorPage } from "@/modules/spots/editor-page";
import { loadSpot } from "../load";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("spots.editor");
  return { title: t("titleEdit"), robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/spots/[id]/edit">) {
  const { locale, id } = await params;
  setRequestLocale(locale as Locale);
  const env = getSupabaseEnv();
  if (!env) notFound();
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) redirect({ href: { pathname: "/auth/login", query: { next: `/spots/${id}/edit` } }, locale: locale as Locale });
  const spot = await loadSpot(id);
  if (!spot || spot.author_id !== user!.id) notFound();
  const location = await getSpotExactLocation(supabase!, spot.id);
  return <SpotEditorPage spot={spot} location={location} supabaseUrl={env.url} />;
}
