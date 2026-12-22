"use server";

import {
  commentSchema,
  postCreateSchema,
  postUpdateSchema,
  reactionSchema,
  reportSchema,
  fieldErrors,
} from "@fpv/core";
import { POST_MEDIA_BUCKET } from "@fpv/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/supabase/server";
import { type ActionResult, communityErrorKey } from "./errors";

const SESSION_EXPIRED = "auth.errors.sessionExpired";

async function requireUser() {
  const { supabase, user } = await getCurrentUser();
  return supabase && user ? { supabase, user } : null;
}

function refreshPublicPages() {
  // Dashboard (ISR) pokazuje najnowsze posty.
  revalidatePath("/[locale]", "page");
}

export type PostDraftResult =
  | { ok: true; postId: string; published: boolean }
  | { ok: false; error?: string; fieldErrors?: Record<string, string> };

/**
 * Tworzy post. Bez mediów od razu publikuje; z mediami tworzy szkic (widoczny tylko dla autora),
 * do którego przeglądarka wysyła pliki, a potem wywołuje publishPostAction.
 */
export async function createPostAction(input: { category: string; body: string; withMedia: boolean }): Promise<PostDraftResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = postCreateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };

  const { data, error } = await ctx.supabase
    .from("posts")
    .insert({
      category: parsed.data.category,
      body: parsed.data.body,
      published_at: input.withMedia ? null : new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: communityErrorKey(error) };
  if (!input.withMedia) refreshPublicPages();
  return { ok: true, postId: data.id, published: !input.withMedia };
}

const mediaItemSchema = z.object({
  kind: z.enum(["image", "video"]),
  path: z.string().min(1).max(200),
  thumb_path: z.string().min(1).max(200).nullable().optional(),
  position: z.number().int().min(0).max(4),
  width: z.number().int().min(1).max(10000).nullable(),
  height: z.number().int().min(1).max(10000).nullable(),
});

/** Dołącza wysłane pliki do szkicu i publikuje go. Ścieżki i istnienie plików sprawdza baza. */
export async function publishPostAction(postId: string, media: unknown): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(postId);
  const items = z.array(mediaItemSchema).max(5).safeParse(media);
  if (!id.success || !items.success) return { ok: false, error: "community.errors.generic" };

  const prefix = `${ctx.user.id}/${id.data}/`;
  if (items.data.some((m) => !m.path.startsWith(prefix) || (m.thumb_path && !m.thumb_path.startsWith(prefix)))) {
    return { ok: false, error: "community.errors.notAllowed" };
  }

  if (items.data.length) {
    const { error } = await ctx.supabase.from("post_media").insert(items.data.map((m) => ({ ...m, post_id: id.data })));
    if (error) return { ok: false, error: communityErrorKey(error) };
  }
  const { data, error } = await ctx.supabase
    .from("posts")
    .update({ published_at: new Date().toISOString() })
    .eq("id", id.data)
    .select("id");
  if (error || !data?.length) return { ok: false, error: communityErrorKey(error) };
  refreshPublicPages();
  return { ok: true };
}

export async function updatePostAction(input: { postId: string; category: string; body: string }): Promise<PostDraftResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = postUpdateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const { data, error } = await ctx.supabase
    .from("posts")
    .update({ category: parsed.data.category, body: parsed.data.body })
    .eq("id", parsed.data.postId)
    .select("id");
  if (error) return { ok: false, error: communityErrorKey(error) };
  if (!data?.length) return { ok: false, error: "community.errors.notAllowed" };
  refreshPublicPages();
  return { ok: true, postId: parsed.data.postId, published: true };
}

/** Usuwa własny post razem z plikami w storage (oszczędność miejsca w planie Free). */
export async function deletePostAction(postId: string): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(postId);
  if (!id.success) return { ok: false, error: "community.errors.generic" };

  const { data: post } = await ctx.supabase.from("posts").select("author_id").eq("id", id.data).maybeSingle();
  if (!post || post.author_id !== ctx.user.id) return { ok: false, error: "community.errors.notAllowed" };

  const folder = `${ctx.user.id}/${id.data}`;
  const { data: files } = await ctx.supabase.storage.from(POST_MEDIA_BUCKET).list(folder, { limit: 20 });
  if (files?.length) {
    await ctx.supabase.storage.from(POST_MEDIA_BUCKET).remove(files.map((f) => `${folder}/${f.name}`));
  }
  const { error } = await ctx.supabase.from("posts").delete().eq("id", id.data);
  if (error) return { ok: false, error: communityErrorKey(error) };
  refreshPublicPages();
  return { ok: true };
}

export async function addCommentAction(input: {
  postId?: string;
  buildId?: string;
  articleId?: string;
  spotId?: string;
  parentId?: string | null;
  body: string;
}): Promise<{ ok: true } | { ok: false; error?: string; fieldErrors?: Record<string, string> }> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = commentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const { error } = await ctx.supabase.from("comments").insert({
    post_id: parsed.data.postId ?? null,
    build_id: parsed.data.buildId ?? null,
    article_id: parsed.data.articleId ?? null,
    spot_id: parsed.data.spotId ?? null,
    parent_id: parsed.data.parentId ?? null,
    body: parsed.data.body,
  });
  if (error) return { ok: false, error: communityErrorKey(error) };
  return { ok: true };
}

export async function deleteCommentAction(commentId: string): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(commentId);
  if (!id.success) return { ok: false, error: "community.errors.generic" };
  const { data, error } = await ctx.supabase.from("comments").delete().eq("id", id.data).select("id");
  if (error) return { ok: false, error: communityErrorKey(error) };
  if (!data?.length) return { ok: false, error: "community.errors.notAllowed" };
  return { ok: true };
}

/** Ustawia, zmienia albo usuwa (kind = null) reakcję na post lub komentarz. */
export async function setReactionAction(input: { postId?: string; commentId?: string; kind: string | null }): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = reactionSchema.safeParse(input);
  if (!parsed.success || (!parsed.data.postId === !parsed.data.commentId)) return { ok: false, error: "community.errors.generic" };
  const { postId, commentId, kind } = parsed.data;
  const column = postId ? "post_id" : "comment_id";
  const target = (postId ?? commentId)!;

  const { data: existing } = await ctx.supabase
    .from("reactions")
    .select("id, kind")
    .eq("user_id", ctx.user.id)
    .eq(column, target)
    .maybeSingle();

  let error;
  if (!kind) {
    if (existing) ({ error } = await ctx.supabase.from("reactions").delete().eq("id", existing.id));
  } else if (existing) {
    if (existing.kind !== kind) ({ error } = await ctx.supabase.from("reactions").update({ kind }).eq("id", existing.id));
  } else {
    ({ error } = await ctx.supabase.from("reactions").insert(postId ? { post_id: target, kind } : { comment_id: target, kind }));
  }
  if (error) return { ok: false, error: communityErrorKey(error) };
  return { ok: true };
}

const BOOKMARK_COLUMN = {
  post: "post_id",
  build: "build_id",
  component: "component_id",
  article: "article_id",
  spot: "spot_id",
} as const;
export type BookmarkKind = keyof typeof BOOKMARK_COLUMN;

/** Zapisuje albo usuwa z zapisanych post, build, komponent, artykuł lub miejscówkę. */
export async function setBookmarkAction(targetId: string, saved: boolean, kind: BookmarkKind = "post"): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(targetId);
  const column = BOOKMARK_COLUMN[kind];
  if (!id.success || !column) return { ok: false, error: "community.errors.generic" };
  const { error } = saved
    ? await ctx.supabase.from("bookmarks").insert({ [column]: id.data } as Partial<Record<(typeof BOOKMARK_COLUMN)[BookmarkKind], string>>)
    : await ctx.supabase.from("bookmarks").delete().eq("user_id", ctx.user.id).eq(column, id.data);
  if (error && error.code !== "23505") return { ok: false, error: communityErrorKey(error) };
  return { ok: true };
}

export async function setFollowAction(userId: string, follow: boolean): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(userId);
  if (!id.success || id.data === ctx.user.id) return { ok: false, error: "community.errors.generic" };
  const { error } = follow
    ? await ctx.supabase.from("follows").insert({ followee_id: id.data })
    : await ctx.supabase.from("follows").delete().eq("follower_id", ctx.user.id).eq("followee_id", id.data);
  if (error && error.code !== "23505") return { ok: false, error: communityErrorKey(error) };
  revalidatePath("/[locale]/u/[username]", "page");
  return { ok: true };
}

export async function reportAction(input: {
  targetType: string;
  targetId: string;
  reason: string;
  details?: string;
}): Promise<{ ok: true } | { ok: false; error?: string; fieldErrors?: Record<string, string> }> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const { targetType, targetId, reason, details } = parsed.data;
  const { error } = await ctx.supabase.from("reports").insert({
    target_type: targetType,
    post_id: targetType === "post" ? targetId : null,
    comment_id: targetType === "comment" ? targetId : null,
    profile_id: targetType === "profile" ? targetId : null,
    build_id: targetType === "build" ? targetId : null,
    review_id: targetType === "review" ? targetId : null,
    spot_id: targetType === "spot" ? targetId : null,
    reason,
    details,
  });
  if (error) return { ok: false, error: communityErrorKey(error, "community.errors.duplicateReport") };
  return { ok: true };
}

/** Zgłoszenie otrzymanej wiadomości prywatnej: baza dołącza kopię tylko tej wiadomości. */
export async function reportMessageAction(input: {
  messageId: number;
  reason: string;
  details?: string;
}): Promise<{ ok: true } | { ok: false; error?: string; fieldErrors?: Record<string, string> }> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = reportSchema.pick({ reason: true, details: true }).extend({ messageId: z.number().int().positive() }).safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const { error } = await ctx.supabase.rpc("report_message", {
    p_message: parsed.data.messageId,
    p_reason: parsed.data.reason,
    p_details: parsed.data.details ?? undefined,
  });
  if (error) return { ok: false, error: communityErrorKey(error) };
  return { ok: true };
}

export async function markNotificationsReadAction(): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const { error } = await ctx.supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", ctx.user.id)
    .is("read_at", null);
  if (error) return { ok: false, error: communityErrorKey(error) };
  return { ok: true };
}
