import {
  countCommentReactions,
  getPost,
  getViewerCommentReactions,
  listComments,
  threadComments,
} from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/og/meta";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { CommentsSection } from "@/modules/community/comments";
import { PostCard } from "@/modules/community/post-card";
import { loadViewer } from "@/modules/community/server";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const load = cache(async (id: string) => {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  return supabase ? getPost(supabase, id) : null;
});

export async function generateMetadata({ params }: PageProps<"/[locale]/community/post/[id]">): Promise<Metadata> {
  const { id } = await params;
  const post = await load(id);
  if (!post) return {};
  const author = post.author?.display_name ?? post.author?.username ?? "";
  return await pageMeta({ title: `${author}: ${post.body.slice(0, 60)}`, description: post.body.slice(0, 160), defaultImage: true });
}

export default async function PostPage({ params }: PageProps<"/[locale]/community/post/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as Locale);
  const post = await load(id);
  if (!post) notFound();
  const t = await getTranslations("community");
  const { supabase, user } = await getCurrentUser();
  const env = getSupabaseEnv();
  if (!supabase || !env) notFound();

  const comments = await listComments(supabase, { postId: post.id });
  const ids = comments.map((c) => c.id);
  const [viewer, reactionCounts, myCommentReactions] = await Promise.all([
    loadViewer(supabase, user?.id ?? null, [post.id]),
    countCommentReactions(supabase, ids),
    user ? getViewerCommentReactions(supabase, user.id, ids) : Promise.resolve({}),
  ]);
  const now = new Date().toISOString();

  return (
    <div className="animate-fade-up mx-auto max-w-3xl space-y-5">
      <Link href="/community" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("backToFeed")}
      </Link>
      <h1 className="sr-only">{post.author?.display_name ?? post.author?.username}</h1>
      <PostCard post={post} viewer={viewer} supabaseUrl={env.url} now={now} variant="detail" />
      <Card className="p-4 md:p-5">
        <CommentsSection
          target={{ postId: post.id }}
          path={`/community/post/${post.id}`}
          threads={threadComments(comments)}
          viewerId={user?.id ?? null}
          reactions={myCommentReactions}
          reactionCounts={reactionCounts}
          supabaseUrl={env.url}
          now={now}
          canComment={!!post.published_at && !post.hidden_at}
        />
      </Card>
    </div>
  );
}
