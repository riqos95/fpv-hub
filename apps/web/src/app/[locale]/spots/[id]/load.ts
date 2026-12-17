import { getSpot } from "@fpv/db";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Miejscówka widoczna dla bieżącego użytkownika (RLS: ukryte tylko dla autora i moderacji). */
export const loadSpot = cache(async (id: string) => {
  if (!UUID.test(id)) return null;
  const supabase = await createClient();
  return supabase ? getSpot(supabase, id) : null;
});
