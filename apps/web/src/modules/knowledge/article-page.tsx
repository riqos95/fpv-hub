import { REGULATIONS_CATEGORY, markdownToc, parseMarkdown, readingMinutes } from "@fpv/core";
import { ShareButton } from "@/modules/shared/share-button";
import {
  type ArticleDetail,
  avatarUrl,
  countCommentReactions,
  getViewerCommentReactions,
  isArticleBookmarked,
  listComments,
  threadComments,
} from "@fpv/db";
import { ArrowLeft, ClipboardCheck, Pencil, Scale } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { DemoBadge } from "@/modules/builds/ui";
import { CommentsSection } from "@/modules/community/comments";
import { BookmarkButton, TimeAgo } from "@/modules/community/post-parts";
import { LevelBadge, categoryName } from "./article-card";
import { MarkdownView, articleImagePrefix } from "./markdown-view";
import { canEditArticle, getEditorContext } from "./server";
import { RankBadge } from "@/modules/ranks/rank-badge";

/** Ostrzeżenie przy przepisach: obowiązuje aktualne prawo i oficjalne źródła. */
export async function RegulationsWarning() {
  const t = await getTranslations("knowledge.regulations");
  return (
    <Alert variant="warning" data-testid="regulations-warning">
      <p className="font-medium">{t("title")}</p>
      <p className="mt-1">{t("body")}</p>
    </Alert>
  );
}

export async function ArticlePage({ article, supabaseUrl }: { article: ArticleDetail; supabaseUrl: string }) {
  const t = await getTranslations("knowledge");
  const locale = await getLocale();
  const ctx = await getEditorContext();
  const { supabase, user } = ctx;
  if (!supabase) return null;

  const published = !!article.published_at;
  const [bookmarked, comments] = await Promise.all([
    user && published ? isArticleBookmarked(supabase, user.id, article.id) : Promise.resolve(false),
    listComments(supabase, { articleId: article.id }),
  ]);
  const commentIds = comments.map((c) => c.id);
  const [myCommentReactions, reactionCounts] = await Promise.all([
    user ? getViewerCommentReactions(supabase, user.id, commentIds) : Promise.resolve({}),
    countCommentReactions(supabase, commentIds),
  ]);
  const now = new Date().toISOString();

  const prefix = articleImagePrefix(supabaseUrl);
  const blocks = parseMarkdown(article.body, { isAllowedImage: (src) => src.startsWith(prefix) });
  const toc = markdownToc(blocks);
  const isRegulations = article.category?.slug === REGULATIONS_CATEGORY;
  const authorName = article.author ? (article.author.display_name ?? article.author.username) : t("editorialTeam");

  return (
    <div className="animate-fade-up space-y-6">
      <Link href="/knowledge" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>

      <header className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {article.category && (
            <Link href={{ pathname: "/knowledge", query: { category: article.category.slug } }}>
              <Badge variant="muted">{categoryName(article.category, locale)}</Badge>
            </Link>
          )}
          <LevelBadge level={article.level} />
          {article.is_demo && <DemoBadge label={t("demo")} />}
          {!published && <Badge variant="warning">{t("draft")}</Badge>}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{article.title}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          {article.author ? (
            <Link href={`/u/${article.author.username}`} className="inline-flex items-center gap-2 hover:text-foreground">
              <Avatar src={avatarUrl(supabaseUrl, article.author.avatar_path)} name={authorName} className="size-6" />
              {authorName}
              <RankBadge points={article.author.points} />
            </Link>
          ) : (
            <span>{authorName}</span>
          )}
          {article.published_at && (
            <span>
              {t("published")} <TimeAgo date={article.published_at} now={now} />
              {article.edited_at ? ` · ${t("edited")}` : ""}
            </span>
          )}
          <span>{t("readingTime", { minutes: readingMinutes(article.body) })}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {user && published && <BookmarkButton targetId={article.id} initial={bookmarked} kind="article" withLabel />}
          {published && <ShareButton title={article.title} />}
          {canEditArticle(ctx, article.author_id) && (
            <Button asChild variant="secondary" size="sm">
              <Link href={`/knowledge/${article.slug}/edit`} data-testid="article-edit">
                <Pencil aria-hidden />
                {t("edit")}
              </Link>
            </Button>
          )}
        </div>
      </header>

      {isRegulations && <RegulationsWarning />}
      {isRegulations && (
        <Button asChild variant="secondary" className="print:hidden">
          <Link href="/cheatsheet" data-testid="cheatsheet-link">
            <ClipboardCheck aria-hidden />
            {t("cheatsheetLink")}
          </Link>
        </Button>
      )}
      {article.is_demo && <Alert variant="info">{t("demoNote")}</Alert>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-w-0 space-y-6">
          <Card className="p-5 md:p-7">
            <MarkdownView blocks={blocks} />
          </Card>
          {isRegulations && (
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <Scale className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t("regulations.footer")}
            </p>
          )}
          <Card className="p-4 md:p-5">
            <CommentsSection
              target={{ articleId: article.id }}
              path={`/knowledge/${article.slug}`}
              threads={threadComments(comments)}
              viewerId={user?.id ?? null}
              reactions={myCommentReactions}
              reactionCounts={reactionCounts}
              supabaseUrl={supabaseUrl}
              now={now}
              canComment={published}
            />
          </Card>
        </div>
        {toc.length > 1 && (
          <aside className="order-first xl:order-none xl:sticky xl:top-6 xl:self-start">
            <Card className="p-4">
              <p className="mb-2 text-sm font-semibold">{t("toc")}</p>
              <ol className="space-y-1.5 text-sm" data-testid="article-toc">
                {toc.map((h) => (
                  <li key={h.id} className={h.level === 3 ? "pl-3" : undefined}>
                    <a href={`#${h.id}`} className="text-muted-foreground hover:text-foreground">
                      {h.text}
                    </a>
                  </li>
                ))}
              </ol>
            </Card>
          </aside>
        )}
      </div>
    </div>
  );
}
