import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { ArticleEditorPage } from "@/modules/knowledge/editor-page";
import { getEditorContext } from "@/modules/knowledge/server";
import { loadArticle } from "../load";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("knowledge.editor");
  return { title: t("titleEdit"), robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/knowledge/[slug]/edit">) {
  const { locale, slug } = await params;
  setRequestLocale(locale as Locale);
  const env = getSupabaseEnv();
  if (!env) notFound();
  const path = `/knowledge/${slug}/edit`;
  const ctx = await getEditorContext();
  if (!ctx.user) redirect({ href: { pathname: "/auth/login", query: { next: path } }, locale: locale as Locale });
  const article = await loadArticle(slug);
  // Owner edytuje każdy artykuł, moderator tylko własny (to samo wymusza RLS).
  if (!article || !ctx.role || (ctx.role !== "owner" && article.author_id !== ctx.user!.id)) notFound();
  return <ArticleEditorPage article={article} ctx={ctx} supabaseUrl={env.url} path={path} />;
}
