"use server";

import { buildSpecs, componentSubmissionSchema, fieldErrors, parseSpecFields } from "@fpv/core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/supabase/server";
import { type ActionResult, communityErrorKey } from "@/modules/community/errors";

/**
 * Zgłoszenia części od użytkowników. Status (pending), brak zdjęcia i flag katalogu,
 * limity (10 na dobę, 20 oczekujących) i widoczność egzekwuje baza (RLS + trigger);
 * tu walidacja wejścia i mapowanie błędów.
 */

const SESSION_EXPIRED = "auth.errors.sessionExpired";
const GENERIC = "community.errors.generic";
const NOT_ALLOWED = "community.errors.notAllowed";

const BUCKET = "component-media";

/**
 * Ustawia (albo usuwa, gdy path = null) zdjęcie części. Uprawnienia (owner z MFA albo autor
 * oczekującego zgłoszenia), folder i istnienie pliku sprawdza RPC set_component_image.
 * Poprzednie pliki zwrócone przez bazę są usuwane ze Storage.
 */
export async function setComponentImageAction(componentId: string, path: string | null, thumbPath: string | null): Promise<ActionResult> {
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(componentId);
  if (!id.success) return { ok: false, error: GENERIC };
  const prefix = `${user.id}/${id.data}/`;
  if ((path && !path.startsWith(prefix)) || (thumbPath && (!path || !thumbPath.startsWith(prefix)))) return { ok: false, error: NOT_ALLOWED };
  const { data, error } = await supabase.rpc("set_component_image", {
    p_id: id.data,
    // null czyści zdjęcie (typy generatora nie oznaczają argumentów jako nullable).
    p_path: path as unknown as string,
    p_thumb: thumbPath as unknown as string,
  });
  if (error) return { ok: false, error: communityErrorKey(error) };
  await removeFiles(supabase, data);
  revalidatePath("/[locale]/components", "layout");
  revalidatePath("/[locale]/admin", "layout");
  return { ok: true };
}

async function removeFiles(db: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>["supabase"]>, result: unknown) {
  const parsed = z.object({ paths: z.array(z.string()) }).safeParse(result);
  if (parsed.success && parsed.data.paths.length) await db.storage.from(BUCKET).remove(parsed.data.paths);
}

export type SubmitResult = { ok: true; id: string } | { ok: false; error?: string; fieldErrors?: Record<string, string> };

export async function submitComponentAction(input: unknown): Promise<SubmitResult> {
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return { ok: false, error: SESSION_EXPIRED };
  const p = componentSubmissionSchema.safeParse(input);
  if (!p.success) return { ok: false, fieldErrors: fieldErrors(p.error) };
  const cat = await supabase.from("component_categories").select("spec_fields").eq("id", p.data.categoryId).maybeSingle();
  if (!cat.data) return { ok: false, fieldErrors: { categoryId: "admin.component.category" } };
  const specs = buildSpecs(parseSpecFields(cat.data.spec_fields), p.data.specs);
  if (!specs.ok) return { ok: false, fieldErrors: { [`spec.${specs.field}`]: "admin.component.specValue" } };

  const { data, error } = await supabase
    .from("components")
    .insert({
      category_id: p.data.categoryId,
      name: p.data.name,
      manufacturer: p.data.manufacturer,
      source_url: p.data.sourceUrl,
      price_pln: p.data.pricePln,
      description: p.data.description,
      specs: specs.specs,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: communityErrorKey(error) };
  revalidatePath("/[locale]/components/submit", "page");
  revalidatePath("/[locale]/admin", "layout");
  return { ok: true, id: data.id };
}

/** Usunięcie własnego, niezatwierdzonego zgłoszenia (zatwierdzonych baza nie pozwala usunąć). */
export async function deleteSubmissionAction(componentId: string): Promise<ActionResult> {
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return { ok: false, error: SESSION_EXPIRED };
  const id = z.uuid().safeParse(componentId);
  if (!id.success) return { ok: false, error: GENERIC };
  // Pliki zdjęcia (własny folder) usuwamy przed wierszem; błąd plików nie blokuje usunięcia.
  const { data: row } = await supabase.from("components").select("image_path, image_thumb_path").eq("id", id.data).eq("created_by", user.id).maybeSingle();
  const files = [row?.image_path, row?.image_thumb_path].filter((p): p is string => !!p && p.startsWith(`${user.id}/`));
  if (files.length) await supabase.storage.from(BUCKET).remove(files);
  const { data, error } = await supabase
    .from("components")
    .delete()
    .eq("id", id.data)
    .eq("created_by", user.id)
    .neq("status", "approved")
    .select("id");
  if (error) return { ok: false, error: communityErrorKey(error) };
  if (!data?.length) return { ok: false, error: NOT_ALLOWED };
  revalidatePath("/[locale]/components/submit", "page");
  return { ok: true };
}
