import type { Tables } from "../types";
import type { DbClient } from "./profiles";

export type ChecklistItem = Pick<Tables<"checklist_items">, "id" | "section" | "label" | "created_at">;

/** Własne punkty listy kontrolnej zalogowanej osoby (RLS: tylko własne). */
export async function listChecklistItems(db: DbClient): Promise<ChecklistItem[]> {
  const { data, error } = await db
    .from("checklist_items")
    .select("id, section, label, created_at")
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw error;
  return data ?? [];
}
