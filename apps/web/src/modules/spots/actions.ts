"use server";

import { SPOT_LIMITS, fieldErrors, spotSchema } from "@fpv/core";
import { SPOT_MEDIA_BUCKET } from "@fpv/db";
import { z } from "zod";
import { getCurrentUser } from "@/lib/supabase/server";
import { type ActionResult, communityErrorKey } from "@/modules/community/errors";

const SESSION_EXPIRED = "auth.errors.sessionExpired";
const GENERIC = "community.errors.generic";

async function requireUser() {
  const { supabase, user } = await getCurrentUser();
  return supabase && user ? { supabase, user } : null;
}

export type SaveSpotResult = { ok: true; spotId: string } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

/**
 * Tworzy albo aktualizuje miejscówkę i jej dokładną lokalizację (osobna tabela widoczna tylko dla autora).
 * Pozycję publiczną (dokładną albo zaokrągloną) liczy baza; uprawnienia i limity egzekwują RLS i triggery.
 */
export async function saveSpotAction(input: unknown, spotId?: string | null): Promise<SaveSpotResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = spotSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed.error) };
  const s = parsed.data;
  const row = { name: s.name, description: s.description, obstacles: s.obstacles, terrain: s.terrain, access: s.access, hide_exact: s.hideExact };

  if (spotId) {
    const id = z.uuid().safeParse(spotId);
    if (!id.success) return { ok: false, error: GENERIC };
    const { data, error } = await ctx.supabase.from("spots").update(row).eq("id", id.data).select("id");
    if (error) return { ok: false, error: communityErrorKey(error) };
    if (!data?.length) return { ok: false, error: "community.errors.notAllowed" };
    const loc = await ctx.supabase.from("spot_locations").update({ lat: s.lat, lng: s.lng }).eq("spot_id", id.data).select("spot_id");
    if (loc.error) return { ok: false, error: communityErrorKey(loc.error) };
    if (!loc.data?.length) {
      const ins = await ctx.supabase.from("spot_locations").insert({ spot_id: id.data, lat: s.lat, lng: s.lng });
      if (ins.error) return { ok: false, error: communityErrorKey(ins.error) };
    }
    return { ok: true, spotId: id.data };
  }

  const { data, error } = await ctx.supabase.from("spots").insert(row).select("id").single();
  if (error || !data) return { ok: false, error: communityErrorKey(error) };
  const loc = await ctx.supabase.from("spot_locations").insert({ spot_id: data.id, lat: s.lat, lng: s.lng });
  if (loc.error) {
    // Bez lokalizacji miejscówka nie trafiłaby na mapę: wycofujemy całość.
    await ctx.supabase.from("spots").delete().eq("id", data.id);
    return { ok: false, error: communityErrorKey(loc.error) };
  }
  return { ok: true, spotId: data.id };
}

/** Usuwa własną miejscówkę razem z plikami zdjęć. */
export async function deleteSpotAction(spotId: string): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(spotId);
  if (!id.success) return { ok: false, error: GENERIC };
  const { data: spot } = await ctx.supabase.from("spots").select("author_id").eq("id", id.data).maybeSingle();
  if (!spot || spot.author_id !== ctx.user.id) return { ok: false, error: "community.errors.notAllowed" };
  const folder = `${ctx.user.id}/${id.data}`;
  const { data: files } = await ctx.supabase.storage.from(SPOT_MEDIA_BUCKET).list(folder, { limit: 20 });
  if (files?.length) await ctx.supabase.storage.from(SPOT_MEDIA_BUCKET).remove(files.map((f) => `${folder}/${f.name}`));
  const { error } = await ctx.supabase.from("spots").delete().eq("id", id.data);
  if (error) return { ok: false, error: communityErrorKey(error) };
  return { ok: true };
}

/** Ustawia albo usuwa (rating = null) ocenę miejscówki. */
export async function rateSpotAction(spotId: string, rating: number | null): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = z.object({ spotId: z.uuid(), rating: z.number().int().min(1).max(5).nullable() }).safeParse({ spotId, rating });
  if (!parsed.success) return { ok: false, error: GENERIC };
  const { spotId: s, rating: r } = parsed.data;
  const existing = await ctx.supabase.from("spot_ratings").select("rating").eq("spot_id", s).eq("user_id", ctx.user.id).maybeSingle();
  let error;
  if (r === null) {
    ({ error } = await ctx.supabase.from("spot_ratings").delete().eq("spot_id", s).eq("user_id", ctx.user.id));
  } else if (existing.data) {
    ({ error } = await ctx.supabase.from("spot_ratings").update({ rating: r }).eq("spot_id", s).eq("user_id", ctx.user.id));
  } else {
    ({ error } = await ctx.supabase.from("spot_ratings").insert({ spot_id: s, rating: r }));
  }
  if (error) return { ok: false, error: communityErrorKey(error) };
  return { ok: true };
}

const mediaSchema = z
  .array(
    z.object({
      path: z.string().min(1).max(200),
      thumb_path: z.string().min(1).max(200).nullable().optional(),
      position: z.number().int().min(0).max(SPOT_LIMITS.imagesMax - 1),
      width: z.number().int().min(1).max(10000).nullable(),
      height: z.number().int().min(1).max(10000).nullable(),
    }),
  )
  .max(SPOT_LIMITS.imagesMax);

/** Dołącza wysłane zdjęcia (plik musi istnieć w storage: sprawdza baza). */
export async function attachSpotMediaAction(spotId: string, media: unknown): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(spotId);
  const items = mediaSchema.safeParse(media);
  if (!id.success || !items.success) return { ok: false, error: GENERIC };
  const prefix = `${ctx.user.id}/${id.data}/`;
  if (items.data.some((m) => !m.path.startsWith(prefix) || (m.thumb_path && !m.thumb_path.startsWith(prefix)))) {
    return { ok: false, error: "community.errors.notAllowed" };
  }
  if (!items.data.length) return { ok: true };
  const { error } = await ctx.supabase.from("spot_media").insert(items.data.map((m) => ({ spot_id: id.data, ...m })));
  if (error) return { ok: false, error: communityErrorKey(error) };
  return { ok: true };
}

/** Usuwa zdjęcia miejscówki (wiersze i pliki). */
export async function removeSpotMediaAction(spotId: string, mediaIds: string[]): Promise<ActionResult> {
  const ctx = await requireUser();
  if (!ctx) return { ok: false, error: SESSION_EXPIRED };
  const parsed = z.object({ spotId: z.uuid(), ids: z.array(z.uuid()).max(10) }).safeParse({ spotId, ids: mediaIds });
  if (!parsed.success) return { ok: false, error: GENERIC };
  if (!parsed.data.ids.length) return { ok: true };
  const { data, error } = await ctx.supabase
    .from("spot_media")
    .delete()
    .eq("spot_id", parsed.data.spotId)
    .in("id", parsed.data.ids)
    .select("path, thumb_path");
  if (error) return { ok: false, error: communityErrorKey(error) };
  const paths = (data ?? []).flatMap((m) => [m.path, m.thumb_path ?? ""]).filter((p) => p.startsWith(`${ctx.user.id}/`));
  if (paths.length) await ctx.supabase.storage.from(SPOT_MEDIA_BUCKET).remove(paths);
  return { ok: true };
}
