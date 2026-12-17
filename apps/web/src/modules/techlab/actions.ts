"use server";

import { getBuild } from "@fpv/db";
import { z } from "zod";
import { getCurrentUser } from "@/lib/supabase/server";

export type TechlabBuildOption = { id: string; name: string; isDemo: boolean };
export type TechlabBuild = {
  id: string;
  name: string;
  weightG: number | null;
  parts: { slot: string; name: string; quantity: number; unitPrice: number | null; weightG: number | null }[];
};

/** Buildy do wczytania w kalkulatorach (RLS: opublikowane i własne szkice). */
export async function searchBuildsAction(query: string): Promise<TechlabBuildOption[]> {
  const { supabase } = await getCurrentUser();
  if (!supabase) return [];
  const q = String(query ?? "")
    .trim()
    .slice(0, 60)
    .replace(/[\\%_,()]/g, " ")
    .trim();
  if (q.length < 2) return [];
  const { data } = await supabase
    .from("builds")
    .select("id, name, is_demo")
    .ilike("name", `%${q}%`)
    .is("hidden_at", null)
    .order("rating_count", { ascending: false })
    .limit(8);
  return (data ?? []).map((b) => ({ id: b.id, name: b.name, isDemo: b.is_demo }));
}

function specWeight(specs: unknown): number | null {
  const w = specs && typeof specs === "object" ? (specs as Record<string, unknown>).weight_g : null;
  return typeof w === "number" && Number.isFinite(w) && w > 0 ? w : null;
}

export async function loadBuildAction(id: string): Promise<TechlabBuild | null> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return null;
  const { supabase } = await getCurrentUser();
  if (!supabase) return null;
  const b = await getBuild(supabase, parsed.data).catch(() => null);
  if (!b) return null;
  return {
    id: b.id,
    name: b.name,
    weightG: b.weight_g,
    parts: b.parts.map((p) => ({
      slot: p.slot,
      name: p.component?.name ?? p.custom_name ?? "",
      quantity: p.quantity,
      unitPrice: p.price_pln !== null ? Number(p.price_pln) : p.component?.price_pln != null ? Number(p.component.price_pln) : null,
      weightG: p.component ? specWeight(p.component.specs) : null,
    })),
  };
}
