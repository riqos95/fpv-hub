import { canonical } from "@/lib/seo";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/og/meta";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { ArticlePage } from "@/modules/knowledge/article-page";
import { loadArticle } from "./load";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/knowledge/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const article = await loadArticle(slug);
  if (!article) return {};
  return {
    ...(await pageMeta({ title: article.title, description: article.excerpt })),
    ...(await canonical(`/knowledge/${article.slug}`)),
    robots: article.published_at ? undefined : { index: false },
  };
}

export default async function Page({ params }: PageProps<"/[locale]/knowledge/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale as Locale);
  const env = getSupabaseEnv();
  const article = await loadArticle(slug);
  if (!article || !env) notFound();
  return <ArticlePage article={article} supabaseUrl={env.url} />;
}
