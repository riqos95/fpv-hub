/**
 * Typy bazy: generowane z projektu Supabase (`pnpm db:types` → types.generated.ts)
 * plus wygodne aliasy używane w aplikacji.
 */
import type { Database, Tables } from "./types.generated";

export type { Database, Json, Tables, TablesInsert, TablesUpdate } from "./types.generated";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type Profile = Tables<"profiles">;
export type Post = Tables<"posts">;
export type PostMedia = Tables<"post_media">;
export type Comment = Tables<"comments">;
export type Reaction = Tables<"reactions">;
export type Report = Tables<"reports">;
export type Notification = Tables<"notifications">;
