import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { SpotDetailPage } from "@/modules/spots/spot-page";
import { loadSpot } from "./load";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/spots/[id]">): Promise<Metadata> {
  const { id } = await params;
  const spot = await loadSpot(id);
  if (!spot) return {};
  return { title: spot.name, description: spot.description?.slice(0, 160) ?? undefined, robots: spot.hidden_at ? { index: false } : undefined };
}

export default async function Page({ params }: PageProps<"/[locale]/spots/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as Locale);
  const env = getSupabaseEnv();
  const spot = await loadSpot(id);
  if (!spot || !env) notFound();
  const ctx = await getCurrentUser();
  return <SpotDetailPage spot={spot} ctx={ctx} supabaseUrl={env.url} />;
}
