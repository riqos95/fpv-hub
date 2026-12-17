"use server";

import { checklistItemSchema, fieldErrors } from "@fpv/core";
import type { ChecklistItem } from "@fpv/db";
import { z } from "zod";
import { getCurrentUser } from "@/lib/supabase/server";
import {
  type ActionResult,
  communityErrorKey,
} from "@/modules/community/errors";

const SESSION_EXPIRED = "auth.errors.sessionExpired";

function errorKey(error: { code?: string | null }) {
  return error.code === "P0413"
    ? "checklist.errors.full"
    : communityErrorKey(error);
}

/** Dodaje własny punkt listy. Właściciel, limity i blokada konta są pilnowane w bazie (RLS + trigger). */
export async function addChecklistItemAction(
  input: unknown,
): Promise<ActionResult<ChecklistItem>> {
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return { ok: false, error: SESSION_EXPIRED };
  const parsed = checklistItemSchema.safeParse(input);
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    return {
      ok: false,
      error: errors.label ?? errors.section ?? "community.errors.generic",
    };
  }
  const { data, error } = await supabase
    .from("checklist_items")
    .insert(parsed.data)
    .select("id, section, label, created_at")
    .single();
  if (error || !data)
    return {
      ok: false,
      error: error ? errorKey(error) : "community.errors.generic",
    };
  return { ok: true, data };
}

export async function deleteChecklistItemAction(
  id: unknown,
): Promise<ActionResult> {
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) return { ok: false, error: SESSION_EXPIRED };
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { ok: false, error: "community.errors.generic" };
  const { data, error } = await supabase
    .from("checklist_items")
    .delete()
    .eq("id", parsed.data)
    .select("id");
  if (error) return { ok: false, error: errorKey(error) };
  if (!data?.length) return { ok: false, error: "community.errors.notAllowed" };
  return { ok: true };
}
