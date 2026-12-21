import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Profile } from "../types";

export type DbClient = SupabaseClient<Database>;

export const AVATAR_BUCKET = "avatars";

const PROFILE_COLUMNS =
  "id, username, display_name, bio, avatar_path, location, experience_level, favorite_style, points, created_at, updated_at";

export async function getProfileById(db: DbClient, id: string): Promise<Profile | null> {
  const { data, error } = await db.from("profiles").select(PROFILE_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function getProfileByUsername(db: DbClient, username: string): Promise<Profile | null> {
  const { data, error } = await db.from("profiles").select(PROFILE_COLUMNS).eq("username", username.toLowerCase()).maybeSingle();
  if (error) throw error;
  return data;
}

export async function getOwnRole(db: DbClient, userId: string) {
  const { data, error } = await db.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data?.role ?? null;
}

export async function getOwnBan(db: DbClient, userId: string) {
  const { data, error } = await db
    .from("account_bans")
    .select("reason, expires_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (data.expires_at && new Date(data.expires_at) <= new Date()) return null;
  return data;
}

/** Publiczny URL awatara (bucket publiczny, ścieżka kontrolowana przez CHECK w bazie). */
export function avatarUrl(supabaseUrl: string, path: string | null): string | null {
  if (!path) return null;
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/${AVATAR_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
