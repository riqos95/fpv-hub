"use server";

import { feedbackSchema } from "@fpv/core";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type FeedbackResult = { ok: true } | { ok: false; error: string; field?: "kind" | "body" };

/**
 * Wysłanie uwagi. Działa także bez konta (sesja anon). Autora, status i limity ustawia baza
 * (trigger), więc klient może przekazać wyłącznie rodzaj, treść i ścieżkę strony.
 */
export async function submitFeedbackAction(input: { kind: string; body: string; pagePath?: string | null }): Promise<FeedbackResult> {
  const parsed = feedbackSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: `validation.${issue?.message ?? "feedback.bodyShort"}`, field: issue?.path[0] === "kind" ? "kind" : "body" };
  }
  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "auth.errors.notConfigured" };
  // Bez .select(): wysyłający nie ma prawa odczytu uwag (RLS), więc nie prosimy o zwrot wiersza.
  const { error } = await supabase
    .from("feedback")
    .insert({ kind: parsed.data.kind, body: parsed.data.body, page_path: parsed.data.pagePath });
  if (error) {
    if (error.code === "P0429") return { ok: false, error: "feedback.errors.rateLimited" };
    if (error.code === "42501") return { ok: false, error: "community.errors.notAllowed" };
    return { ok: false, error: "community.errors.generic" };
  }
  revalidatePath("/[locale]/admin", "layout");
  return { ok: true };
}
