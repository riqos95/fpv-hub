import type { Tables } from "../types";
import type { AuthorSummary } from "./community";
import type { DbClient } from "./profiles";

/** Uwagi od użytkowników. Odczyt tylko dla staff z MFA (RLS); inni dostają pustą listę. */
export type FeedbackItem = Pick<Tables<"feedback">, "id" | "user_id" | "kind" | "body" | "page_path" | "status" | "handled_at" | "created_at"> & {
  author: AuthorSummary | null;
};

export type FeedbackStatus = "new" | "done";

const AUTHOR = "id, username, display_name, avatar_path, points";

export async function listFeedback(db: DbClient, status: FeedbackStatus, limit = 100): Promise<FeedbackItem[]> {
  const { data, error } = await db
    .from("feedback")
    .select("id, user_id, kind, body, page_path, status, handled_at, created_at")
    .eq("status", status)
    .order(status === "new" ? "created_at" : "handled_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  const rows = data ?? [];
  // user_id wskazuje auth.users (bez relacji do profiles w API): autorów dociągamy osobno.
  const ids = [...new Set(rows.map((r) => r.user_id).filter((v): v is string => !!v))];
  const authors = ids.length ? await db.from("profiles").select(AUTHOR).in("id", ids) : { data: [], error: null };
  if (authors.error) throw authors.error;
  const byId = new Map((authors.data ?? []).map((a) => [a.id, a as AuthorSummary]));
  return rows.map((r) => ({ ...r, author: r.user_id ? (byId.get(r.user_id) ?? null) : null }));
}

export async function countNewFeedback(db: DbClient): Promise<number> {
  const { count, error } = await db.from("feedback").select("id", { count: "exact", head: true }).eq("status", "new");
  if (error) throw error;
  return count ?? 0;
}
