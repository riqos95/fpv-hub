"use server";

import { BUILD_LIMITS, buildSchema, fieldErrors, normalizeUserSearch, reviewSchema } from "@fpv/core";
import { BUILD_MEDIA_BUCKET, searchComponentsForPicker } from "@fpv/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/supabase/server";
import { type ActionResult, communityErrorKey } from "@/modules/community/errors";

const SESSION_EXPIRED = "auth.errors.sessionExpired";
const GENERIC = "community.errors.generic";

async function requireUser() {
  const { supabase, user } = await getCurrentUser();
  return supabase && user ? { supabase, user } : null;
}

function refreshPublicPages() {
  // Dashboard (ISR) pokazuje popularne buildy i nowe komponenty.
  revalidatePath("/[locale]", "page");
}

export type SaveBuildResult = { ok: true; buildId: string } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

/**
 * Tworzy albo aktualizuje build wraz z listą części (lista jest zastępowana w całości).
 * Uprawnienia i limity egzekwuje baza (RLS, triggery); tu tylko walidacja i mapowanie błędów.
 */
export async function saveBuildAction(input: unknown, buildId?: string | null): Promise<SaveBuildResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = buildSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const d = parsed.data;
  const row = {
    name: d.name,
    category: d.category,
    purpose: d.purpose,
    video_system: d.videoSystem,
    control_system: d.controlSystem,
    weight_g: d.weightG,
    description: d.description,
    published_at: d.publish ? new Date().toISOString() : null,
  };

  // Części spoza bazy trafiają do bazy części (albo są podpinane pod istniejące) przed zapisem buildu,
  // żeby błąd (np. limit) nie zostawił buildu bez części.
  const parts = [];
  for (const [i, p] of d.parts.entries()) {
    if (p.componentId || !p.customName || !p.manufacturer) {
      parts.push(p);
      continue;
    }
    const { data: componentId, error } = await ctx.supabase.rpc("add_build_component", {
      p_slot: p.slot,
      p_manufacturer: p.manufacturer,
      p_name: p.customName,
    });
    if (error || !componentId) {
      if (error?.code === "22023") return { ok: false, fieldErrors: { [`parts.${i}.customName`]: "build.partNameTooLong" } };
      return { ok: false, error: error?.code === "P0429" ? "builds.editor.partsRateLimited" : communityErrorKey(error) };
    }
    parts.push({ ...p, componentId, customName: null });
  }

  let id: string;
  if (buildId) {
    const parsedId = z.uuid().safeParse(buildId);
    if (!parsedId.success) return { ok: false, error: GENERIC };
    const { data, error } = await ctx.supabase.from("builds").update(row).eq("id", parsedId.data).select("id");
    if (error) return { ok: false, error: communityErrorKey(error) };
    if (!data?.length) return { ok: false, error: "community.errors.notAllowed" };
    id = parsedId.data;
    const del = await ctx.supabase.from("build_components").delete().eq("build_id", id);
    if (del.error) return { ok: false, error: communityErrorKey(del.error) };
  } else {
    const { data, error } = await ctx.supabase.from("builds").insert(row).select("id").single();
    if (error || !data) return { ok: false, error: communityErrorKey(error) };
    id = data.id;
  }

  if (parts.length) {
    const { error } = await ctx.supabase.from("build_components").insert(
      parts.map((p, i) => ({
        build_id: id,
        slot: p.slot,
        component_id: p.componentId,
        custom_name: p.componentId ? null : p.customName,
        quantity: p.quantity,
        price_pln: p.pricePln,
        notes: p.notes,
        position: i,
      })),
    );
    if (error) {
      // Nowy build bez części byłby mylący: wycofujemy go.
      if (!buildId) await ctx.supabase.from("builds").delete().eq("id", id);
      return { ok: false, error: communityErrorKey(error) };
    }
  }
  refreshPublicPages();
  return { ok: true, buildId: id };
}

export async function deleteBuildAction(buildId: string): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(buildId);
  if (!id.success) return { ok: false, error: GENERIC };
  // Najpierw pliki (Storage nie usuwa ich razem z wierszem), potem build (części i zdjęcia kaskadowo).
  const folder = `${ctx.user.id}/${id.data}`;
  const { data: files } = await ctx.supabase.storage.from(BUILD_MEDIA_BUCKET).list(folder, { limit: 100 });
  if (files?.length) await ctx.supabase.storage.from(BUILD_MEDIA_BUCKET).remove(files.map((f) => `${folder}/${f.name}`));
  const { data, error } = await ctx.supabase.from("builds").delete().eq("id", id.data).select("id");
  if (error) return { ok: false, error: communityErrorKey(error) };
  if (!data?.length) return { ok: false, error: "community.errors.notAllowed" };
  refreshPublicPages();
  return { ok: true };
}

/** Kopia cudzego (lub własnego) buildu jako szkic użytkownika. */
export async function copyBuildAction(buildId: string): Promise<{ ok: true; buildId: string } | { ok: false; error: string }> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(buildId);
  if (!id.success) return { ok: false, error: GENERIC };
  const { data, error } = await ctx.supabase.rpc("copy_build", { p_build: id.data });
  if (error || !data) return { ok: false, error: communityErrorKey(error) };
  return { ok: true, buildId: data };
}

/** Ustawia albo usuwa (rating = null) ocenę buildu. */
export async function rateBuildAction(buildId: string, rating: number | null): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = z.object({ buildId: z.uuid(), rating: z.number().int().min(1).max(5).nullable() }).safeParse({ buildId, rating });
  if (!parsed.success) return { ok: false, error: GENERIC };
  const { buildId: b, rating: r } = parsed.data;
  const existing = await ctx.supabase.from("build_ratings").select("rating").eq("build_id", b).eq("user_id", ctx.user.id).maybeSingle();
  let error;
  if (r === null) {
    ({ error } = await ctx.supabase.from("build_ratings").delete().eq("build_id", b).eq("user_id", ctx.user.id));
  } else if (existing.data) {
    ({ error } = await ctx.supabase.from("build_ratings").update({ rating: r }).eq("build_id", b).eq("user_id", ctx.user.id));
  } else {
    ({ error } = await ctx.supabase.from("build_ratings").insert({ build_id: b, rating: r }));
  }
  if (error) return { ok: false, error: communityErrorKey(error) };
  refreshPublicPages();
  return { ok: true };
}

const mediaSchema = z
  .array(
    z.object({
      path: z.string().min(1).max(200),
      thumb_path: z.string().min(1).max(200).nullable().optional(),
      position: z.number().int().min(0).max(BUILD_LIMITS.imagesMax - 1),
      width: z.number().int().min(1).max(10000).nullable(),
      height: z.number().int().min(1).max(10000).nullable(),
    }),
  )
  .max(BUILD_LIMITS.imagesMax);

/** Dołącza wysłane zdjęcia do buildu (plik musi istnieć w storage: sprawdza baza). */
export async function attachBuildMediaAction(buildId: string, media: unknown): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(buildId);
  const items = mediaSchema.safeParse(media);
  if (!id.success || !items.success) return { ok: false, error: GENERIC };
  const prefix = `${ctx.user.id}/${id.data}/`;
  if (items.data.some((m) => !m.path.startsWith(prefix) || (m.thumb_path && !m.thumb_path.startsWith(prefix)))) {
    return { ok: false, error: "community.errors.notAllowed" };
  }
  if (!items.data.length) return { ok: true };
  const { error } = await ctx.supabase.from("build_media").insert(items.data.map((m) => ({ build_id: id.data, ...m })));
  if (error) return { ok: false, error: communityErrorKey(error) };
  // Miniaturka na stronie głównej (ISR) ma się pojawić od razu, a nie dopiero po wygaśnięciu cache.
  refreshPublicPages();
  return { ok: true };
}

/** Usuwa zdjęcia buildu (wiersze i pliki). */
export async function removeBuildMediaAction(buildId: string, mediaIds: string[]): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = z.object({ buildId: z.uuid(), ids: z.array(z.uuid()).max(10) }).safeParse({ buildId, ids: mediaIds });
  if (!parsed.success) return { ok: false, error: GENERIC };
  if (!parsed.data.ids.length) return { ok: true };
  const { data, error } = await ctx.supabase
    .from("build_media")
    .delete()
    .eq("build_id", parsed.data.buildId)
    .in("id", parsed.data.ids)
    .select("path, thumb_path");
  if (error) return { ok: false, error: communityErrorKey(error) };
  const paths = (data ?? []).flatMap((m) => [m.path, m.thumb_path ?? ""]).filter((p) => p.startsWith(`${ctx.user.id}/`));
  if (paths.length) await ctx.supabase.storage.from(BUILD_MEDIA_BUCKET).remove(paths);
  refreshPublicPages();
  return { ok: true };
}

export type PickerItem = {
  id: string;
  name: string;
  manufacturer: string;
  pricePln: number | null;
  /** Mediana cen z opublikowanych buildów (gdy brak ceny katalogowej). */
  buildPricePln?: number | null;
  isDemo: boolean;
  /** Miniatura w podpowiedziach (opcjonalne: części zapisane w buildzie mogą jej nie mieć). */
  image_thumb_path?: string | null;
  image_path?: string | null;
  category?: { slug: string } | null;
};

/** Podpowiedzi części z bazy dla edytora buildu. */
export async function searchComponentsAction(query: string, categorySlug: string | null): Promise<PickerItem[]> {
  const { supabase } = await getCurrentUser();
  if (!supabase) return [];
  const q = normalizeUserSearch(String(query ?? "").slice(0, 60));
  const slug = categorySlug && /^[a-z0-9-]{2,40}$/.test(categorySlug) ? categorySlug : null;
  if (!q) return [];
  const rows = await searchComponentsForPicker(supabase, { query: q, categorySlug: slug, limit: 8 }).catch(() => []);
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    manufacturer: c.manufacturer,
    pricePln: c.price_pln === null ? null : Number(c.price_pln),
    buildPricePln: c.build_price?.median ?? null,
    isDemo: c.is_demo,
    image_path: c.image_path,
    image_thumb_path: c.image_thumb_path,
    category: c.category ? { slug: c.category.slug } : null,
  }));
}

/** Dodaje albo aktualizuje opinię użytkownika o komponencie. */
export async function saveReviewAction(input: {
  componentId: string;
  rating: number;
  body?: string | null;
}): Promise<{ ok: true } | { ok: false; error?: string; fieldErrors?: Record<string, string> }> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const { componentId, rating, body } = parsed.data;
  const existing = await ctx.supabase
    .from("component_reviews")
    .select("id")
    .eq("component_id", componentId)
    .eq("author_id", ctx.user.id)
    .maybeSingle();
  const { error } = existing.data
    ? await ctx.supabase.from("component_reviews").update({ rating, body }).eq("id", existing.data.id)
    : await ctx.supabase.from("component_reviews").insert({ component_id: componentId, rating, body });
  if (error) return { ok: false, error: communityErrorKey(error) };
  return { ok: true };
}

export async function deleteReviewAction(componentId: string): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(componentId);
  if (!id.success) return { ok: false, error: GENERIC };
  const { error } = await ctx.supabase.from("component_reviews").delete().eq("component_id", id.data).eq("author_id", ctx.user.id);
  if (error) return { ok: false, error: communityErrorKey(error) };
  return { ok: true };
}
