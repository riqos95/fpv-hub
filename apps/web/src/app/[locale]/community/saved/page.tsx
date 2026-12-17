import { listBookmarkedArticles, listBookmarkedBuilds, listBookmarkedComponents, listBookmarkedPosts, listBookmarkedSpots } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { redirect } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { BuildCard } from "@/modules/builds/build-card";
import { Pill } from "@/modules/builds/ui";
import { ComponentCard } from "@/modules/catalog/component-card";
import { PostCard } from "@/modules/community/post-card";
import { loadViewer } from "@/modules/community/server";
import { ArticleCard } from "@/modules/knowledge/article-card";
import { SpotCard } from "@/modules/spots/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("community.savedPage");
  return { title: t("title"), robots: { index: false } };
}

const TABS = ["posts", "builds", "components", "articles", "spots"] as const;

export default async function SavedPage({ params, searchParams }: PageProps<"/[locale]/community/saved">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const { supabase, user } = await getCurrentUser();
  const env = getSupabaseEnv();
  if (!supabase || !user || !env) {
    return redirect({ href: { pathname: "/auth/login", query: { next: "/community/saved" } }, locale: locale as Locale });
  }
  const t = await getTranslations("community.savedPage");
  const rawTab = (await searchParams).tab;
  const tab = TABS.find((x) => x === rawTab) ?? "posts";
  const now = new Date().toISOString();

  let content: React.ReactNode;
  if (tab === "builds") {
    const builds = await listBookmarkedBuilds(supabase, user.id);
    content =
      builds.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">{t("emptyBuilds")}</Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {builds.map((b) => (
            <li key={b.id}>
              <BuildCard build={b} supabaseUrl={env.url} showCompare={false} />
            </li>
          ))}
        </ul>
      );
  } else if (tab === "articles") {
    const articles = await listBookmarkedArticles(supabase, user.id);
    content =
      articles.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">{t("emptyArticles")}</Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {articles.map((a) => (
            <li key={a.id}>
              <ArticleCard article={a} />
            </li>
          ))}
        </ul>
      );
  } else if (tab === "spots") {
    const spots = await listBookmarkedSpots(supabase, user.id);
    content =
      spots.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">{t("emptySpots")}</Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {spots.map((s) => (
            <li key={s.id}>
              <SpotCard spot={s} supabaseUrl={env.url} />
            </li>
          ))}
        </ul>
      );
  } else if (tab === "components") {
    const components = await listBookmarkedComponents(supabase, user.id);
    content =
      components.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">{t("emptyComponents")}</Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {components.map((c) => (
            <li key={c.id}>
              <ComponentCard component={c} />
            </li>
          ))}
        </ul>
      );
  } else {
    const posts = await listBookmarkedPosts(supabase, user.id);
    const viewer = await loadViewer(supabase, user.id, posts.map((p) => p.id));
    content =
      posts.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">{t("empty")}</Card>
      ) : (
        <ul className="space-y-4">
          {posts.map((p) => (
            <li key={p.id}>
              <PostCard post={p} viewer={viewer} supabaseUrl={env.url} now={now} />
            </li>
          ))}
        </ul>
      );
  }

  return (
    <div className="animate-fade-up mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <nav aria-label={t("title")} className="flex flex-wrap gap-2" data-testid="saved-tabs">
        {TABS.map((x) => (
          <Pill key={x} href={{ pathname: "/community/saved", query: x === "posts" ? {} : { tab: x } }} active={tab === x}>
            {t(`tabs.${x}`)}
          </Pill>
        ))}
      </nav>
      {content}
    </div>
  );
}
