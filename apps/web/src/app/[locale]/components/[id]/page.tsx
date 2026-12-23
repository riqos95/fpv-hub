import { canonical } from "@/lib/seo";
import type { Locale } from "@fpv/i18n";
import { getComponent } from "@fpv/db";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/og/meta";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { ComponentDetailPage } from "@/modules/catalog/detail-page";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const load = cache(async (id: string) => {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  return supabase ? getComponent(supabase, id) : null;
});

export async function generateMetadata({ params }: PageProps<"/[locale]/components/[id]">): Promise<Metadata> {
  const { id } = await params;
  const c = await load(id);
  if (!c) return {};
  return { ...(await pageMeta({ title: `${c.name} (${c.manufacturer})`, description: c.description?.slice(0, 160) })), ...(await canonical(`/components/${c.id}`)) };
}

export default async function Page({ params }: PageProps<"/[locale]/components/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as Locale);
  const env = getSupabaseEnv();
  const component = await load(id);
  if (!component || !env) notFound();
  const ctx = await getCurrentUser();
  return <ComponentDetailPage component={component} ctx={ctx} supabaseUrl={env.url} />;
}
