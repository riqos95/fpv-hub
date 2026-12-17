import { listBookmarkedPosts } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { redirect } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { PostCard } from "@/modules/community/post-card";
import { loadViewer } from "@/modules/community/server";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("community.savedPage");
  return { title: t("title"), robots: { index: false } };
}

export default async function SavedPage({ params }: PageProps<"/[locale]/community/saved">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const { supabase, user } = await getCurrentUser();
  const env = getSupabaseEnv();
  if (!supabase || !user || !env) {
    return redirect({ href: { pathname: "/auth/login", query: { next: "/community/saved" } }, locale: locale as Locale });
  }
  const t = await getTranslations("community.savedPage");
  const posts = await listBookmarkedPosts(supabase, user.id);
  const viewer = await loadViewer(supabase, user.id, posts.map((p) => p.id));
  const now = new Date().toISOString();

  return (
    <div className="animate-fade-up mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      {posts.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">{t("empty")}</Card>
      ) : (
        <ul className="space-y-4">
          {posts.map((p) => (
            <li key={p.id}>
              <PostCard post={p} viewer={viewer} supabaseUrl={env.url} now={now} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
