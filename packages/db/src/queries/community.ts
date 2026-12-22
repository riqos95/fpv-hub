import type { Comment, Notification, Post, PostMedia, Profile } from "../types";
import type { DbClient } from "./profiles";

export const POST_MEDIA_BUCKET = "post-media";

export type AuthorSummary = Pick<Profile, "id" | "username" | "display_name" | "avatar_path" | "points">;
export type MediaItem = Pick<PostMedia, "id" | "kind" | "path" | "thumb_path" | "position" | "width" | "height">;
export type PostWithAuthor = Pick<
  Post,
  | "id"
  | "author_id"
  | "category"
  | "body"
  | "published_at"
  | "edited_at"
  | "mentions"
  | "comment_count"
  | "reaction_count"
  | "hidden_at"
  | "hidden_reason"
  | "created_at"
> & { author: AuthorSummary | null; media: MediaItem[] };

export type CommentWithAuthor = Pick<
  Comment,
  | "id"
  | "post_id"
  | "build_id"
  | "article_id"
  | "spot_id"
  | "author_id"
  | "parent_id"
  | "body"
  | "edited_at"
  | "mentions"
  | "hidden_at"
  | "created_at"
> & { author: AuthorSummary | null };

/** Komentarze są wspólne dla postów, buildów, artykułów i miejscówek (dokładnie jeden cel). */
export type CommentTarget =
  | { postId: string; buildId?: undefined; articleId?: undefined; spotId?: undefined }
  | { buildId: string; postId?: undefined; articleId?: undefined; spotId?: undefined }
  | { articleId: string; postId?: undefined; buildId?: undefined; spotId?: undefined }
  | { spotId: string; postId?: undefined; buildId?: undefined; articleId?: undefined };

export type NotificationItem = Pick<
  Notification,
  "id" | "type" | "detail" | "post_id" | "comment_id" | "build_id" | "article_id" | "spot_id" | "component_id" | "read_at" | "created_at"
> & {
  component: { id: string; name: string } | null;
  actor: AuthorSummary | null;
  post: { id: string; body: string } | null;
  build: { id: string; name: string } | null;
  article: { id: string; slug: string; title: string } | null;
  spot: { id: string; name: string } | null;
};

const AUTHOR = "id, username, display_name, avatar_path, points";
const POST_SELECT = `id, author_id, category, body, mentions, published_at, edited_at, comment_count, reaction_count, hidden_at, hidden_reason, created_at, author:profiles!posts_author_id_fkey(${AUTHOR}), media:post_media(id, kind, path, thumb_path, position, width, height)`;
const COMMENT_SELECT = `id, post_id, build_id, article_id, spot_id, author_id, parent_id, body, mentions, edited_at, hidden_at, created_at, author:profiles!comments_author_id_fkey(${AUTHOR})`;

function sortMedia(p: PostWithAuthor): PostWithAuthor {
  return { ...p, media: [...(p.media ?? [])].sort((a, b) => a.position - b.position) };
}

export type FeedOptions = {
  category?: string | null;
  authorId?: string | null;
  /** Ogranicza do autorów (zakładka „Obserwowani”). Pusta lista = pusty wynik. */
  authorIds?: string[] | null;
  sort?: "new" | "top";
  /** Kursor „new”: data publikacji i id ostatniego posta z poprzedniej strony. */
  cursor?: { publishedAt: string; id: string } | null;
  /** Strona dla „top” (od 0). */
  page?: number;
  limit?: number;
  topWindowDays?: number;
};

/** Opublikowane posty (RLS ukrywa szkice innych i treści ukryte przez moderację). */
export async function listPosts(db: DbClient, o: FeedOptions = {}): Promise<{ posts: PostWithAuthor[]; hasMore: boolean }> {
  const limit = o.limit ?? 20;
  if (o.authorIds && o.authorIds.length === 0) return { posts: [], hasMore: false };

  let q = db.from("posts").select(POST_SELECT).not("published_at", "is", null).is("hidden_at", null);
  if (o.category) q = q.eq("category", o.category);
  if (o.authorId) q = q.eq("author_id", o.authorId);
  if (o.authorIds) q = q.in("author_id", o.authorIds);

  if (o.sort === "top") {
    const since = new Date(Date.now() - (o.topWindowDays ?? 30) * 86_400_000).toISOString();
    const from = (o.page ?? 0) * limit;
    q = q
      .gte("published_at", since)
      .order("reaction_count", { ascending: false })
      .order("comment_count", { ascending: false })
      .order("published_at", { ascending: false })
      .range(from, from + limit);
  } else {
    if (o.cursor) {
      const ts = o.cursor.publishedAt;
      q = q.or(`published_at.lt."${ts}",and(published_at.eq."${ts}",id.lt.${o.cursor.id})`);
    }
    q = q.order("published_at", { ascending: false }).order("id", { ascending: false }).limit(limit + 1);
  }

  const { data, error } = await q;
  if (error) throw error;
  const rows = (data ?? []) as unknown as PostWithAuthor[];
  return { posts: rows.slice(0, limit).map(sortMedia), hasMore: rows.length > limit };
}

/** Pojedynczy post (także własny szkic lub ukryty, jeśli RLS pozwala go zobaczyć). */
export async function getPost(db: DbClient, id: string): Promise<PostWithAuthor | null> {
  const { data, error } = await db.from("posts").select(POST_SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? sortMedia(data as unknown as PostWithAuthor) : null;
}

export async function listComments(db: DbClient, target: CommentTarget): Promise<CommentWithAuthor[]> {
  const base = db.from("comments").select(COMMENT_SELECT);
  const filtered =
    target.postId !== undefined
      ? base.eq("post_id", target.postId)
      : target.buildId !== undefined
        ? base.eq("build_id", target.buildId)
        : target.articleId !== undefined
          ? base.eq("article_id", target.articleId)
          : base.eq("spot_id", target.spotId);
  const { data, error } = await filtered
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as unknown as CommentWithAuthor[];
}

/** Komentarze główne z odpowiedziami (odpowiedzi są jednopoziomowe). */
export function threadComments(comments: CommentWithAuthor[]): { comment: CommentWithAuthor; replies: CommentWithAuthor[] }[] {
  const roots = comments.filter((c) => !c.parent_id);
  const byParent = new Map<string, CommentWithAuthor[]>();
  for (const c of comments) {
    if (!c.parent_id) continue;
    byParent.set(c.parent_id, [...(byParent.get(c.parent_id) ?? []), c]);
  }
  return roots.map((comment) => ({ comment, replies: byParent.get(comment.id) ?? [] }));
}

/** Stan zalogowanego użytkownika dla listy postów: jego reakcje i zapisane. */
export async function getViewerPostState(
  db: DbClient,
  userId: string,
  postIds: string[],
): Promise<{ reactions: Record<string, string>; bookmarks: Set<string> }> {
  if (postIds.length === 0) return { reactions: {}, bookmarks: new Set() };
  const [r, b] = await Promise.all([
    db.from("reactions").select("post_id, kind").eq("user_id", userId).in("post_id", postIds),
    db.from("bookmarks").select("post_id").eq("user_id", userId).in("post_id", postIds),
  ]);
  if (r.error) throw r.error;
  if (b.error) throw b.error;
  const reactions: Record<string, string> = {};
  for (const row of r.data ?? []) if (row.post_id) reactions[row.post_id] = row.kind;
  return { reactions, bookmarks: new Set((b.data ?? []).map((x) => x.post_id).filter((x): x is string => !!x)) };
}

export async function getViewerCommentReactions(db: DbClient, userId: string, commentIds: string[]): Promise<Record<string, string>> {
  if (commentIds.length === 0) return {};
  const { data, error } = await db.from("reactions").select("comment_id, kind").eq("user_id", userId).in("comment_id", commentIds);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const row of data ?? []) if (row.comment_id) out[row.comment_id] = row.kind;
  return out;
}

/** Liczba reakcji na komentarze (komentarze nie mają licznika w tabeli). */
export async function countCommentReactions(db: DbClient, commentIds: string[]): Promise<Record<string, number>> {
  if (commentIds.length === 0) return {};
  const { data, error } = await db.from("reactions").select("comment_id").in("comment_id", commentIds).limit(5000);
  if (error) throw error;
  const out: Record<string, number> = {};
  for (const row of data ?? []) if (row.comment_id) out[row.comment_id] = (out[row.comment_id] ?? 0) + 1;
  return out;
}

/** Rozkład reakcji na post według rodzaju. */
export async function getPostReactionBreakdown(db: DbClient, postId: string): Promise<Record<string, number>> {
  const { data, error } = await db.from("reactions").select("kind").eq("post_id", postId).limit(5000);
  if (error) throw error;
  const out: Record<string, number> = {};
  for (const row of data ?? []) out[row.kind] = (out[row.kind] ?? 0) + 1;
  return out;
}

export async function getFollowCounts(db: DbClient, userId: string): Promise<{ followers: number; following: number }> {
  const [a, b] = await Promise.all([
    db.from("follows").select("follower_id", { count: "exact", head: true }).eq("followee_id", userId),
    db.from("follows").select("followee_id", { count: "exact", head: true }).eq("follower_id", userId),
  ]);
  if (a.error) throw a.error;
  if (b.error) throw b.error;
  return { followers: a.count ?? 0, following: b.count ?? 0 };
}

export async function isFollowing(db: DbClient, followerId: string, followeeId: string): Promise<boolean> {
  const { count, error } = await db
    .from("follows")
    .select("followee_id", { count: "exact", head: true })
    .eq("follower_id", followerId)
    .eq("followee_id", followeeId);
  if (error) throw error;
  return (count ?? 0) > 0;
}

export async function getFolloweeIds(db: DbClient, userId: string): Promise<string[]> {
  const { data, error } = await db.from("follows").select("followee_id").eq("follower_id", userId).limit(1000);
  if (error) throw error;
  return (data ?? []).map((r) => r.followee_id);
}

/** Lista obserwujących albo obserwowanych (profile). */
export async function listFollows(db: DbClient, userId: string, direction: "followers" | "following"): Promise<AuthorSummary[]> {
  const q =
    direction === "followers"
      ? db.from("follows").select(`p:profiles!follows_follower_id_fkey(${AUTHOR})`).eq("followee_id", userId)
      : db.from("follows").select(`p:profiles!follows_followee_id_fkey(${AUTHOR})`).eq("follower_id", userId);
  const { data, error } = await q.order("created_at", { ascending: false }).limit(200);
  if (error) throw error;
  return ((data ?? []) as unknown as { p: AuthorSummary | null }[]).map((r) => r.p).filter((p): p is AuthorSummary => !!p);
}

/** Wyszukiwanie użytkowników po nazwie (zapytanie już znormalizowane: normalizeUserSearch). */
export async function searchProfiles(db: DbClient, normalizedQuery: string, limit = 20): Promise<(AuthorSummary & { bio: string | null })[]> {
  const pattern = `%${normalizedQuery}%`;
  const { data, error } = await db
    .from("profiles")
    .select(`${AUTHOR}, bio`)
    .or(`username.ilike.${pattern},display_name.ilike.${pattern}`)
    .order("username")
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}

/** Podpowiedzi po „@”: nick lub nazwa zaczynająca się od `prefix` ([a-z0-9_]*); najaktywniejsi pierwsi. */
export async function suggestMentions(db: DbClient, prefix: string, limit = 6): Promise<AuthorSummary[]> {
  const pattern = `${prefix.replace(/[^a-z0-9_]/g, "").replace(/_/g, "\\_")}%`;
  const { data, error } = await db
    .from("profiles")
    .select(AUTHOR)
    .or(`username.ilike.${pattern},display_name.ilike.${pattern}`)
    .order("points", { ascending: false })
    .order("username")
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}

export async function countPosts(db: DbClient, authorId: string): Promise<number> {
  const { count, error } = await db
    .from("posts")
    .select("id", { count: "exact", head: true })
    .eq("author_id", authorId)
    .not("published_at", "is", null)
    .is("hidden_at", null);
  if (error) throw error;
  return count ?? 0;
}

export async function listBookmarkedPosts(db: DbClient, userId: string, limit = 50): Promise<PostWithAuthor[]> {
  const { data, error } = await db
    .from("bookmarks")
    .select(`created_at, post:posts(${POST_SELECT})`)
    .eq("user_id", userId)
    .not("post_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data ?? []) as unknown as { post: PostWithAuthor | null }[])
    .map((r) => r.post)
    .filter((p): p is PostWithAuthor => !!p)
    .map(sortMedia);
}

export async function listNotifications(db: DbClient, userId: string, limit = 50): Promise<NotificationItem[]> {
  const { data, error } = await db
    .from("notifications")
    .select(
      `id, type, detail, post_id, comment_id, build_id, article_id, spot_id, component_id, read_at, created_at, actor:profiles!notifications_actor_id_fkey(${AUTHOR}), post:posts(id, body), build:builds(id, name), article:articles(id, slug, title), spot:spots(id, name), component:components(id, name)`,
    )
    .eq("recipient_id", userId)
    // Wiadomości prywatne mają własną ikonę i licznik.
    .neq("type", "message")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as NotificationItem[];
}

export async function countUnreadNotifications(db: DbClient, userId: string): Promise<number> {
  const { count, error } = await db
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", userId)
    // Wiadomości prywatne mają własną ikonę i licznik.
    .neq("type", "message")
    .is("read_at", null);
  if (error) throw error;
  return count ?? 0;
}

/** Publiczny URL pliku w publicznym buckecie (ścieżki kontrolowane przez triggery w bazie). */
export function publicStorageUrl(supabaseUrl: string, bucket: string, path: string): string {
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

/** Publiczny URL pliku posta. */
export function postMediaUrl(supabaseUrl: string, path: string): string {
  return publicStorageUrl(supabaseUrl, POST_MEDIA_BUCKET, path);
}
