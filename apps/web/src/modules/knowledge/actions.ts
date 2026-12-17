"use server";

import { articleExcerpt, articleSchema, fieldErrors, markdownToPlainText } from "@fpv/core";
import { ARTICLE_MEDIA_BUCKET } from "@fpv/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { type ActionResult, communityErrorKey } from "@/modules/community/errors";

const SESSION_EXPIRED = "auth.errors.sessionExpired";

export type SaveArticleResult = { ok: true; slug: string } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

/**
 * Tworzy albo aktualizuje artykuł. Uprawnienia (rola + MFA, moderator tylko własne) egzekwuje baza;
 * czas publikacji ustawia trigger. Pusta zajawka: pierwsze zdania treści.
 */
export async function saveArticleAction(input: unknown, articleId?: string | null): Promise<SaveArticleResult> {
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return { ok: false, error: SESSION_EXPIRED };
  const parsed = articleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const a = parsed.data;
  const row = {
    slug: a.slug,
    category_id: a.categoryId,
    title: a.title,
    excerpt: articleExcerpt(a.excerpt, markdownToPlainText(a.body)).slice(0, 300) || null,
    body: a.body,
    level: a.level,
  };

  if (articleId) {
    const id = z.uuid().safeParse(articleId);
    if (!id.success) return { ok: false, error: "community.errors.generic" };
    const { data: current } = await supabase.from("articles").select("published_at").eq("id", id.data).maybeSingle();
    if (!current) return { ok: false, error: "community.errors.notAllowed" };
    const published_at = a.publish ? (current.published_at ?? new Date().toISOString()) : null;
    const { data, error } = await supabase.from("articles").update({ ...row, published_at }).eq("id", id.data).select("slug");
    if (error) return { ok: false, ...saveError(error) };
    if (!data?.length) return { ok: false, error: "community.errors.notAllowed" };
  } else {
    const { error } = await supabase
      .from("articles")
      .insert({ ...row, author_id: user.id, published_at: a.publish ? new Date().toISOString() : null });
    if (error) return { ok: false, ...saveError(error) };
  }
  revalidatePath("/[locale]", "page");
  return { ok: true, slug: a.slug };
}

function saveError(error: { code?: string | null }): { error?: string; fieldErrors?: Record<string, string> } {
  if (error.code === "23505") return { fieldErrors: { slug: "article.slugTaken" } };
  return { error: communityErrorKey(error) };
}

export async function deleteArticleAction(articleId: string): Promise<ActionResult> {
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(articleId);
  if (!id.success) return { ok: false, error: "community.errors.generic" };
  const { data, error } = await supabase.from("articles").delete().eq("id", id.data).select("body");
  if (error) return { ok: false, error: communityErrorKey(error) };
  if (!data?.length) return { ok: false, error: "community.errors.notAllowed" };
  await removeUnusedImages(supabase, user.id, data[0]!.body);
  revalidatePath("/[locale]", "page");
  return { ok: true };
}

/**
 * Usuwa obrazy usuniętego artykułu z własnego folderu, jeśli nie używa ich inny artykuł
 * (oszczędność miejsca w planie Free). Obrazy innych autorów zostają nietknięte.
 */
async function removeUnusedImages(
  supabase: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>["supabase"]>,
  userId: string,
  body: string,
) {
  const env = getSupabaseEnv();
  if (!env) return;
  const prefix = `${env.url.replace(/\/$/, "")}/storage/v1/object/public/${ARTICLE_MEDIA_BUCKET}/`;
  const paths = new Set<string>();
  for (const m of body.matchAll(/\]\((https:\/\/[^)\s]+)\)/g)) {
    const src = m[1]!;
    if (!src.startsWith(prefix)) continue;
    const path = decodeURIComponent(src.slice(prefix.length));
    if (path.startsWith(`${userId}/`) && /^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,120}$/.test(path)) paths.add(path);
  }
  const unused: string[] = [];
  for (const path of paths) {
    const { count } = await supabase.from("articles").select("id", { count: "exact", head: true }).like("body", `%${path}%`);
    if (!count) unused.push(path);
  }
  if (unused.length) await supabase.storage.from(ARTICLE_MEDIA_BUCKET).remove(unused);
}
