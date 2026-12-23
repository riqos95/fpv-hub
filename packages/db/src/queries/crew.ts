import type { DbClient } from "./profiles";

export type City = { id: number; name: string; region: string };
export type CrewEntry = { city: City; note: string | null };
export type CrewPilot = {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_path: string | null;
  points: number;
  experience_level: string | null;
  favorite_style: string | null;
  city: string;
  region: string;
  note: string | null;
  distance_km: number | null;
};

/** Miejscowości zaczynające się od tekstu (po normalizeCity z @fpv/core), największe pierwsze. */
export async function searchCities(db: DbClient, q: string): Promise<City[]> {
  if (q.length < 2) return [];
  const { data, error } = await db.from("cities").select("id, name, region").like("search", `${q}%`).order("population", { ascending: false }).limit(8);
  if (error) throw error;
  return data ?? [];
}

/** Własny wpis (RLS: tylko swój); null = wyłączone. */
export async function getMyCrew(db: DbClient): Promise<CrewEntry | null> {
  const { data, error } = await db.from("crew_profiles").select("note, city:cities(id, name, region)").maybeSingle();
  if (error) throw error;
  return data?.city ? { city: data.city, note: data.note } : null;
}

export async function listCrew(db: DbClient, radius: number | null): Promise<CrewPilot[]> {
  const { data, error } = await db.rpc("crew_nearby", radius === null ? {} : { p_radius: radius });
  if (error) throw error;
  return (data ?? []) as CrewPilot[];
}
