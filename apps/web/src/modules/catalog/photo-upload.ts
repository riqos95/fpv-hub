"use client";

import { imageExtension } from "@fpv/core";
import { getBrowserClient } from "@/lib/supabase/client";
import { compressPostImage, uploadImageWithThumb } from "@/modules/community/media";
import { setComponentImageAction } from "./actions";
import { COMPONENT_MEDIA_BUCKET } from "./part-thumb";

/**
 * Wysyła własne zdjęcie części: kompresja na urządzeniu (bez EXIF/GPS), plik + miniatura do
 * <uid>/<id części>/, potem zapis ścieżek przez RPC. Zwraca klucz błędu i18n albo null.
 */
export async function uploadComponentPhoto(componentId: string, file: File): Promise<string | null> {
  const supabase = getBrowserClient();
  if (!supabase) return "auth.errors.notConfigured";
  const image = await compressPostImage(file, { thumbnail: true }).catch(() => null);
  if (!image) return "community.errors.imageDecode";
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return "auth.errors.sessionExpired";
  const path = `${auth.user.id}/${componentId}/${Date.now()}.${imageExtension(image.type) ?? "webp"}`;
  let uploaded: { path: string; thumb_path: string | null };
  try {
    uploaded = await uploadImageWithThumb(supabase, COMPONENT_MEDIA_BUCKET, path, image);
  } catch {
    return "community.errors.upload";
  }
  const res = await setComponentImageAction(componentId, uploaded.path, uploaded.thumb_path);
  if (!res.ok) {
    await supabase.storage.from(COMPONENT_MEDIA_BUCKET).remove([uploaded.path, uploaded.thumb_path].filter((p): p is string => !!p));
    return res.error;
  }
  return null;
}
