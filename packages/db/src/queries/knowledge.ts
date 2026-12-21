import type { Tables } from "../types";
import type { AuthorSummary } from "./community";
import type { DbClient } from "./profiles";

export const ARTICLE_MEDIA_BUCKET = "article-media";

type Article = Tables<"articles">;
export type ArticleCategory = Pick<Tables<"article_categories">, "id" | "slug" | "name_pl" | "name_en" | "position">;

export type ArticleSummary = Pick<
  Article,
  "id" | "slug" | "title" | "excerpt" | "level" | "is_demo" | "published_at" | "comment_count" | "edited_at" | "created_at" | "author_id"
> & { author: AuthorSummary | null; category: Pick<ArticleCategory, "slug" | "name_pl" | "name_en"> | null };

export type ArticleDetail = ArticleSummary & Pick<Article, "body" | "category_id" | "updated_at">;

const AUTHOR = "id, username, display_name, avatar_path, points";
const SUMMARY = `id, slug, title, excerpt, level, is_demo, published_at, comment_count, edited_at, created_at, author_id, author:profiles!articles_author_id_fkey(${AUTHOR})`;

/** Wzorzec ILIKE z tekstu użytkownika: bez znaków specjalnych LIKE i składni filtrów PostgREST. */
export function ilikeContains(q: string): string {
  const safe = q.replace(/[\\%_]/g, (c) => `\\${c}`).replace(/[,()"]/g, " ").trim();
  return `%${safe}%`;
}

export async function listArticleCategories(db: DbClient): Promise<ArticleCategory[]> {
  const { data, error } = await db
    .from("article_categories")
    .select("id, slug, name_pl, name_en, position")
    .eq("is_active", true)
    .order("position")
    .order("slug");
  if (error) throw error;
  return data ?? [];
}

/** Liczba opublikowanych artykułów w kategoriach (dla filtrów). */
export async function countArticlesByCategory(db: DbClient): Promise<Record<string, number>> {
  const { data, error } = await db.from("articles").select("category_id").not("published_at", "is", null).limit(5000);
  if (error) throw error;
  const out: Record<string, number> = {};
  for (const r of data ?? []) out[r.category_id] = (out[r.category_id] ?? 0) + 1;
  return out;
}

export type ArticleListOptions = {
  categorySlug?: string;
  level?: string;
  query?: string;
  /** Szkice (widoczne tylko dla staff przez RLS). Domyślnie: tylko opublikowane. */
  drafts?: boolean;
  authorId?: string;
  page?: number;
  limit?: number;
};

export async function listArticles(db: DbClient, o: ArticleListOptions = {}): Promise<{ articles: ArticleSummary[]; total: number }> {
  const limit = o.limit ?? 20;
  const from = ((o.page ?? 1) - 1) * limit;
  const category = o.categorySlug ? "category:article_categories!inner(slug, name_pl, name_en)" : "category:article_categories(slug, name_pl, name_en)";
  let q = db.from("articles").select(`${SUMMARY}, ${category}`, { count: "exact" });
  q = o.drafts ? q.is("published_at", null) : q.not("published_at", "is", null);
  if (o.categorySlug) q = q.eq("category.slug", o.categorySlug);
  if (o.level) q = q.eq("level", o.level);
  if (o.authorId) q = q.eq("author_id", o.authorId);
  if (o.query) {
    const p = ilikeContains(o.query);
    q = q.or(`title.ilike.${p},excerpt.ilike.${p},body.ilike.${p}`);
  }
  const { data, error, count } = await q
    .order(o.drafts ? "updated_at" : "published_at", { ascending: false })
    .order("id")
    .range(from, from + limit - 1);
  if (error) throw error;
  return { articles: (data ?? []) as unknown as ArticleSummary[], total: count ?? 0 };
}

export async function getArticleBySlug(db: DbClient, slug: string): Promise<ArticleDetail | null> {
  const { data, error } = await db
    .from("articles")
    .select(`${SUMMARY}, body, category_id, updated_at, category:article_categories(slug, name_pl, name_en)`)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as ArticleDetail) ?? null;
}

export async function isArticleBookmarked(db: DbClient, userId: string, articleId: string): Promise<boolean> {
  const { count, error } = await db
    .from("bookmarks")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("article_id", articleId);
  if (error) throw error;
  return (count ?? 0) > 0;
}

export async function listBookmarkedArticles(db: DbClient, userId: string, limit = 50): Promise<ArticleSummary[]> {
  const { data, error } = await db
    .from("bookmarks")
    .select(`created_at, article:articles(${SUMMARY}, category:article_categories(slug, name_pl, name_en))`)
    .eq("user_id", userId)
    .not("article_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data ?? []) as unknown as { article: ArticleSummary | null }[])
    .map((r) => r.article)
    .filter((a): a is ArticleSummary => !!a && !!a.published_at);
}
