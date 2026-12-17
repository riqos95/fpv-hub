import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { ArticleEditorPage } from "@/modules/knowledge/editor-page";
import { getEditorContext } from "@/modules/knowledge/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("knowledge.editor");
  return { title: t("titleNew"), robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/knowledge/new">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const env = getSupabaseEnv();
  if (!env) notFound();
  const ctx = await getEditorContext();
  if (!ctx.user) redirect({ href: { pathname: "/auth/login", query: { next: "/knowledge/new" } }, locale: locale as Locale });
  // Artykuły pisze tylko redakcja (owner/moderator); pozostali widzą 404.
  if (!ctx.role) notFound();
  return <ArticleEditorPage article={null} ctx={ctx} supabaseUrl={env.url} path="/knowledge/new" />;
}
