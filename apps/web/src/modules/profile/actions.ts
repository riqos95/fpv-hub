"use server";

import { fieldErrors, profileUpdateSchema } from "@fpv/core";
import { AVATAR_BUCKET, getProfileById } from "@fpv/db";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/supabase/server";
import { type FormState, str } from "@/modules/auth/form-state";

export async function updateProfileAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return { status: "error", formError: "auth.errors.sessionExpired" };

  const raw = {
    username: str(form, "username"),
    displayName: str(form, "displayName"),
    bio: str(form, "bio"),
    location: str(form, "location"),
    experienceLevel: str(form, "experienceLevel"),
    favoriteStyle: str(form, "favoriteStyle"),
  };
  const parsed = profileUpdateSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values: raw };

  const p = parsed.data;
  const { data, error } = await supabase
    .from("profiles")
    .update({
      username: p.username,
      display_name: p.displayName ?? null,
      bio: p.bio ?? null,
      location: p.location ?? null,
      experience_level: p.experienceLevel ?? null,
      favorite_style: p.favoriteStyle ?? null,
    })
    .eq("id", user.id)
    .select("id");

  if (error?.code === "23505") return { status: "error", fieldErrors: { username: "username.taken" }, values: raw };
  if (error) return { status: "error", formError: "profile.errors.saveFailed", values: raw };
  // RLS zwraca 0 wierszy, gdy edycja jest zablokowana (np. konto zablokowane).
  if (!data?.length) return { status: "error", formError: "profile.errors.notAllowed", values: raw };

  revalidatePath("/[locale]/u/[username]", "page");
  return { status: "success", message: "profile.saved" };
}

/** Ustawia (lub usuwa) awatar po uploadzie z przeglądarki. Ścieżka musi być w folderze użytkownika. */
export async function setAvatarAction(path: string | null): Promise<{ ok: boolean; error?: string }> {
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return { ok: false, error: "auth.errors.sessionExpired" };
  if (path !== null && !new RegExp(`^${user.id}/avatar-\\d{10,16}\\.(webp|jpg)$`).test(path)) {
    return { ok: false, error: "profile.errors.avatarInvalid" };
  }

  const current = await getProfileById(supabase, user.id);
  const { data, error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", user.id).select("id");
  if (error || !data?.length) return { ok: false, error: "profile.errors.saveFailed" };

  // Sprzątanie poprzedniego pliku (oszczędność miejsca w planie Free).
  if (current?.avatar_path && current.avatar_path !== path) {
    await supabase.storage.from(AVATAR_BUCKET).remove([current.avatar_path]);
  }
  revalidatePath("/[locale]/u/[username]", "page");
  return { ok: true };
}
