import { getBuild } from "@fpv/db";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Build widoczny dla bieżącego użytkownika (RLS: cudze szkice i ukryte = brak). */
export const loadBuild = cache(async (id: string) => {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  return supabase ? getBuild(supabase, id) : null;
});
