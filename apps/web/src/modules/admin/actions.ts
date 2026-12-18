"use server";

import {
  articleCategorySchema,
  banExpiry,
  banSchema,
  buildSpecs,
  componentCategorySchema,
  componentFormSchema,
  fieldErrors,
  modReasonSchema,
  newsSchema,
  parseSpecFields,
} from "@fpv/core";
import { MOD_CONTENT_TYPES } from "@fpv/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/supabase/server";
import { type ActionResult, communityErrorKey } from "@/modules/community/errors";

/**
 * Akcje panelu admina. Każda wywołuje bazę sesją zalogowanej osoby: uprawnienia (rola, MFA, ochrona
 * ownera) sprawdzają funkcje RPC i RLS. Tu tylko walidacja wejścia i sprzątanie plików.
 */

const SESSION_EXPIRED = "auth.errors.sessionExpired";
const GENERIC = "community.errors.generic";
const NOT_ALLOWED = "community.errors.notAllowed";

export type FormResult = { ok: true; id?: string } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

async function session() {
  const { supabase, user } = await getCurrentUser();
  return supabase && user ? { supabase, user } : null;
}

function done() {
  revalidatePath("/[locale]/admin", "layout");
}

function reasonError(r: unknown): string | null {
  const p = modReasonSchema.safeParse(r);
  return p.success ? null : `validation.${p.error.issues[0]?.message ?? "admin.reasonShort"}`;
}

/** Usuwa pliki zwrócone przez funkcję moderacji ({bucket, paths}). Błąd plików nie cofa usunięcia treści. */
async function removeFiles(db: NonNullable<Awaited<ReturnType<typeof session>>>["supabase"], result: unknown) {
  const parsed = z.object({ bucket: z.string().nullable(), paths: z.array(z.string()) }).safeParse(result);
  if (!parsed.success || !parsed.data.bucket || parsed.data.paths.length === 0) return;
  await db.storage.from(parsed.data.bucket).remove(parsed.data.paths);
}

// ---------------------------------------------------------------- zgłoszenia

const reportStatus = z.enum(["open", "resolved", "dismissed"]);

export async function resolveReportAction(reportId: string, status: string, resolution: string): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const p = z
    .object({ id: z.uuid(), status: reportStatus, resolution: z.string().trim().max(500) })
    .safeParse({ id: reportId, status, resolution });
  if (!p.success) return { ok: false, error: GENERIC };
  const { error } = await ctx.supabase.rpc("mod_resolve_report", {
    p_report: p.data.id,
    p_status: p.data.status,
    p_resolution: p.data.resolution || undefined,
  });
  if (error) return { ok: false, error: communityErrorKey(error) };
  done();
  return { ok: true };
}

// ---------------------------------------------------------------- treści

const contentType = z.enum(MOD_CONTENT_TYPES);

export async function setHiddenAction(type: string, id: string, hidden: boolean, reason: string): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const p = z.object({ type: contentType, id: z.uuid(), hidden: z.boolean() }).safeParse({ type, id, hidden });
  if (!p.success) return { ok: false, error: GENERIC };
  if (hidden) {
    const err = reasonError(reason);
    if (err) return { ok: false, error: err };
  }
  const r = hidden ? reason.trim() : undefined;
  const { id: target, hidden: h } = p.data;
  const { error } =
    p.data.type === "post"
      ? await ctx.supabase.rpc("mod_set_post_hidden", { p_post: target, p_hidden: h, p_reason: r })
      : p.data.type === "comment"
        ? await ctx.supabase.rpc("mod_set_comment_hidden", { p_comment: target, p_hidden: h, p_reason: r })
        : p.data.type === "build"
          ? await ctx.supabase.rpc("mod_set_build_hidden", { p_build: target, p_hidden: h, p_reason: r })
          : p.data.type === "review"
            ? await ctx.supabase.rpc("mod_set_review_hidden", { p_review: target, p_hidden: h, p_reason: r })
            : await ctx.supabase.rpc("mod_set_spot_hidden", { p_spot: target, p_hidden: h, p_reason: r });
  if (error) return { ok: false, error: communityErrorKey(error) };
  done();
  return { ok: true };
}

export async function deleteContentAction(type: string, id: string, reason: string): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const p = z.object({ type: contentType, id: z.uuid() }).safeParse({ type, id });
  if (!p.success) return { ok: false, error: GENERIC };
  const err = reasonError(reason);
  if (err) return { ok: false, error: err };
  const { data, error } = await ctx.supabase.rpc("mod_delete_content", { p_type: p.data.type, p_id: p.data.id, p_reason: reason.trim() });
  if (error) return { ok: false, error: communityErrorKey(error) };
  await removeFiles(ctx.supabase, data);
  done();
  return { ok: true };
}

// ---------------------------------------------------------------- użytkownicy

export async function banUserAction(input: { userId: string; reason: string; duration: string }): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const p = banSchema.safeParse(input);
  if (!p.success) {
    const key = p.error.issues[0]?.message;
    return { ok: false, error: key?.startsWith("admin.") ? `validation.${key}` : GENERIC };
  }
  const { error } = await ctx.supabase.rpc("admin_ban_user", {
    p_target: p.data.userId,
    p_reason: p.data.reason,
    p_expires_at: banExpiry(p.data.duration) ?? undefined,
  });
  if (error) return { ok: false, error: communityErrorKey(error) };
  done();
  return { ok: true };
}

export async function unbanUserAction(userId: string): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(userId);
  if (!id.success) return { ok: false, error: GENERIC };
  const { error } = await ctx.supabase.rpc("admin_unban_user", { p_target: id.data });
  if (error) return { ok: false, error: communityErrorKey(error) };
  done();
  return { ok: true };
}

export async function resetProfileAction(userId: string, reason: string): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(userId);
  if (!id.success) return { ok: false, error: GENERIC };
  const err = reasonError(reason);
  if (err) return { ok: false, error: err };
  const { data, error } = await ctx.supabase.rpc("mod_reset_profile", { p_user: id.data, p_reason: reason.trim() });
  if (error) return { ok: false, error: communityErrorKey(error) };
  await removeFiles(ctx.supabase, data);
  done();
  return { ok: true };
}

/** Nadanie albo odebranie roli moderatora (tylko owner z MFA; rolę ownera chroni baza). */
export async function setModeratorAction(userId: string, moderator: boolean): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(userId);
  if (!id.success) return { ok: false, error: GENERIC };
  const { error } = await ctx.supabase.rpc("admin_set_role", {
    p_target: id.data,
    // Brak roli = zwykły użytkownik; funkcja przyjmuje NULL.
    p_role: (moderator ? "moderator" : null) as unknown as "moderator",
  });
  if (error) return { ok: false, error: communityErrorKey(error) };
  done();
  return { ok: true };
}

// ---------------------------------------------------------------- aktualności

export async function saveNewsAction(input: unknown, newsId: string | null): Promise<FormResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const p = newsSchema.safeParse(input);
  if (!p.success) return { ok: false, fieldErrors: fieldErrors(p.error) };
  const row = { title: p.data.title, body: p.data.body, link_url: p.data.linkUrl };
  if (newsId) {
    const id = z.uuid().safeParse(newsId);
    if (!id.success) return { ok: false, error: GENERIC };
    const current = await ctx.supabase.from("news_items").select("published_at").eq("id", id.data).maybeSingle();
    const published_at = p.data.published ? (current.data?.published_at ?? new Date().toISOString()) : null;
    const { data, error } = await ctx.supabase.from("news_items").update({ ...row, published_at }).eq("id", id.data).select("id");
    if (error) return { ok: false, error: communityErrorKey(error) };
    if (!data?.length) return { ok: false, error: NOT_ALLOWED };
    done();
    revalidatePath("/[locale]", "page");
    return { ok: true, id: id.data };
  }
  const { data, error } = await ctx.supabase
    .from("news_items")
    .insert({ ...row, published_at: p.data.published ? new Date().toISOString() : null })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: communityErrorKey(error) };
  done();
  revalidatePath("/[locale]", "page");
  return { ok: true, id: data.id };
}

export async function deleteNewsAction(newsId: string): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(newsId);
  if (!id.success) return { ok: false, error: GENERIC };
  const { data, error } = await ctx.supabase.from("news_items").delete().eq("id", id.data).select("id");
  if (error) return { ok: false, error: communityErrorKey(error) };
  if (!data?.length) return { ok: false, error: NOT_ALLOWED };
  done();
  revalidatePath("/[locale]", "page");
  return { ok: true };
}

// ---------------------------------------------------------------- komponenty (owner)

export async function saveComponentAction(input: unknown, componentId: string | null): Promise<FormResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const p = componentFormSchema.safeParse(input);
  if (!p.success) return { ok: false, fieldErrors: fieldErrors(p.error) };
  const cat = await ctx.supabase.from("component_categories").select("spec_fields").eq("id", p.data.categoryId).maybeSingle();
  if (!cat.data) return { ok: false, fieldErrors: { categoryId: "admin.component.category" } };
  const specs = buildSpecs(parseSpecFields(cat.data.spec_fields), p.data.specs);
  if (!specs.ok) return { ok: false, fieldErrors: { [`spec.${specs.field}`]: "admin.component.specValue" } };
  const row = {
    category_id: p.data.categoryId,
    name: p.data.name,
    manufacturer: p.data.manufacturer,
    price_pln: p.data.pricePln,
    description: p.data.description,
    compatibility: p.data.compatibility,
    is_demo: p.data.isDemo,
    verified: p.data.verified,
    source_url: p.data.sourceUrl,
    specs: specs.specs,
  };
  if (componentId) {
    const id = z.uuid().safeParse(componentId);
    if (!id.success) return { ok: false, error: GENERIC };
    const { data, error } = await ctx.supabase.from("components").update(row).eq("id", id.data).select("id");
    if (error) return { ok: false, error: communityErrorKey(error) };
    if (!data?.length) return { ok: false, error: NOT_ALLOWED };
    done();
    return { ok: true, id: id.data };
  }
  const { data, error } = await ctx.supabase.from("components").insert(row).select("id").single();
  if (error || !data) return { ok: false, error: communityErrorKey(error) };
  done();
  return { ok: true, id: data.id };
}

export async function deleteComponentAction(componentId: string): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(componentId);
  if (!id.success) return { ok: false, error: GENERIC };
  const { data: row } = await ctx.supabase.from("components").select("image_path, image_thumb_path").eq("id", id.data).maybeSingle();
  const { data, error } = await ctx.supabase.from("components").delete().eq("id", id.data).select("id");
  if (error) return { ok: false, error: communityErrorKey(error) };
  if (!data?.length) return { ok: false, error: NOT_ALLOWED };
  // Zdjęcie części (staff z MFA może usuwać pliki w component-media); błąd plików nie cofa usunięcia.
  const files = [row?.image_path, row?.image_thumb_path].filter((p): p is string => !!p);
  if (files.length) await ctx.supabase.storage.from("component-media").remove(files);
  done();
  return { ok: true };
}

// ---------------------------------------------------------------- zgłoszenia części (staff z MFA)

/** Zatwierdzenie lub odrzucenie zgłoszonej części (RPC: rola, MFA, audit log, powiadomienie). */
export async function reviewComponentAction(componentId: string, approve: boolean, reason?: string): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(componentId);
  if (!id.success) return { ok: false, error: GENERIC };
  if (!approve) {
    const err = reasonError(reason);
    if (err) return { ok: false, error: err };
  }
  const { error } = await ctx.supabase.rpc("mod_review_component", {
    p_id: id.data,
    p_approve: approve,
    p_reason: approve ? undefined : (reason ?? "").trim(),
  });
  if (error) return { ok: false, error: error.code === "22023" ? "admin.submissions.alreadyReviewed" : communityErrorKey(error) };
  done();
  revalidatePath("/[locale]/components", "layout");
  return { ok: true };
}

// ---------------------------------------------------------------- kategorie (owner)

const categoryKind = z.enum(["component", "article"]);

export async function saveCategoryAction(kind: string, input: unknown, categoryId: string | null): Promise<FormResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const k = categoryKind.safeParse(kind);
  if (!k.success) return { ok: false, error: GENERIC };
  const id = categoryId ? z.uuid().safeParse(categoryId) : null;
  if (id && !id.success) return { ok: false, error: GENERIC };

  let res;
  if (k.data === "component") {
    const p = componentCategorySchema.safeParse(input);
    if (!p.success) return { ok: false, fieldErrors: fieldErrors(p.error) };
    const row = {
      slug: p.data.slug,
      name_pl: p.data.namePl,
      name_en: p.data.nameEn,
      position: p.data.position,
      is_active: p.data.isActive,
      icon: p.data.icon,
      spec_fields: p.data.specFields,
    };
    res = id?.success
      ? await ctx.supabase.from("component_categories").update(row).eq("id", id.data).select("id")
      : await ctx.supabase.from("component_categories").insert(row).select("id");
  } else {
    const p = articleCategorySchema.safeParse(input);
    if (!p.success) return { ok: false, fieldErrors: fieldErrors(p.error) };
    const row = { slug: p.data.slug, name_pl: p.data.namePl, name_en: p.data.nameEn, position: p.data.position, is_active: p.data.isActive };
    res = id?.success
      ? await ctx.supabase.from("article_categories").update(row).eq("id", id.data).select("id")
      : await ctx.supabase.from("article_categories").insert(row).select("id");
  }
  if (res.error) {
    if (res.error.code === "23505") return { ok: false, fieldErrors: { slug: "admin.category.slugTaken" } };
    return { ok: false, error: communityErrorKey(res.error) };
  }
  if (!res.data?.length) return { ok: false, error: NOT_ALLOWED };
  done();
  return { ok: true, id: res.data[0]!.id };
}

export async function deleteCategoryAction(kind: string, categoryId: string): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const k = categoryKind.safeParse(kind);
  const id = z.uuid().safeParse(categoryId);
  if (!k.success || !id.success) return { ok: false, error: GENERIC };
  const table = k.data === "component" ? "component_categories" : "article_categories";
  const { data, error } = await ctx.supabase.from(table).delete().eq("id", id.data).select("id");
  // 23503: kategoria ma komponenty/artykuły (ON DELETE RESTRICT); wtedy można ją tylko ukryć.
  if (error?.code === "23503") return { ok: false, error: "admin.errors.categoryInUse" };
  if (error) return { ok: false, error: communityErrorKey(error) };
  if (!data?.length) return { ok: false, error: NOT_ALLOWED };
  done();
  return { ok: true };
}

// ---------------------------------------------------------------- uwagi użytkowników

export async function setFeedbackStatusAction(feedbackId: string, doneFlag: boolean): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(feedbackId);
  if (!id.success || typeof doneFlag !== "boolean") return { ok: false, error: GENERIC };
  const { error } = await ctx.supabase.rpc("mod_set_feedback_status", { p_id: id.data, p_done: doneFlag });
  if (error) return { ok: false, error: communityErrorKey(error) };
  done();
  return { ok: true };
}

export async function deleteFeedbackAction(feedbackId: string): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(feedbackId);
  if (!id.success) return { ok: false, error: GENERIC };
  const { error } = await ctx.supabase.rpc("mod_delete_feedback", { p_id: id.data });
  if (error) return { ok: false, error: communityErrorKey(error) };
  done();
  return { ok: true };
}

// ---------------------------------------------------------------- części dodane z buildów

/** Usunięcie niezweryfikowanej części dodanej z buildu (moderator) albo dowolnej (owner). Buildy zachowują nazwę. */
export async function deleteBuildPartAction(componentId: string): Promise<ActionResult> {
  const ctx = await session();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(componentId);
  if (!id.success) return { ok: false, error: GENERIC };
  const { error } = await ctx.supabase.rpc("mod_delete_build_component", { p_id: id.data });
  if (error) return { ok: false, error: communityErrorKey(error) };
  done();
  revalidatePath("/[locale]/components", "layout");
  revalidatePath("/[locale]/builds", "layout");
  return { ok: true };
}
