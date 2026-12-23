import { canonical } from "@/lib/seo";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/og/meta";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { BuildDetailPage } from "@/modules/builds/detail-page";
import { loadBuild } from "./load";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/builds/[id]">): Promise<Metadata> {
  const { id } = await params;
  const build = await loadBuild(id);
  if (!build) return {};
  return {
    ...(await pageMeta({ title: build.name, description: build.description?.slice(0, 160) })),
    ...(await canonical(`/builds/${build.id}`)),
    robots: build.published_at ? undefined : { index: false },
  };
}

export default async function Page({ params }: PageProps<"/[locale]/builds/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as Locale);
  const env = getSupabaseEnv();
  const build = await loadBuild(id);
  if (!build || !env) notFound();
  const ctx = await getCurrentUser();
  return <BuildDetailPage build={build} ctx={ctx} supabaseUrl={env.url} />;
}
