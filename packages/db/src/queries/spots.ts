import type { Tables } from "../types";
import type { AuthorSummary } from "./community";
import type { DbClient } from "./profiles";

export const SPOT_MEDIA_BUCKET = "spot-media";

type Spot = Tables<"spots">;

export type SpotMediaItem = { id: string; path: string; thumb_path: string | null; position: number; width: number | null; height: number | null };

/** Miejscówka do mapy i list: tylko pozycja publiczna (dokładna jest w `spot_locations`, widoczna wyłącznie dla autora). */
export type SpotSummary = Pick<
  Spot,
  | "id"
  | "author_id"
  | "name"
  | "terrain"
  | "access"
  | "hide_exact"
  | "public_lat"
  | "public_lng"
  | "rating_avg"
  | "rating_count"
  | "comment_count"
  | "hidden_at"
  | "created_at"
> & { author: AuthorSummary | null; media: SpotMediaItem[] };

export type SpotDetail = SpotSummary & Pick<Spot, "description" | "obstacles" | "hidden_reason" | "edited_at" | "updated_at">;

const AUTHOR = "id, username, display_name, avatar_path, points";
const SUMMARY = `id, author_id, name, terrain, access, hide_exact, public_lat, public_lng, rating_avg, rating_count, comment_count, hidden_at, created_at, author:profiles!spots_author_id_fkey(${AUTHOR}), media:spot_media(id, path, thumb_path, position, width, height)`;
const DETAIL = `${SUMMARY}, description, obstacles, hidden_reason, edited_at, updated_at`;

function normalize<T extends SpotSummary>(s: T): T {
  return { ...s, media: [...(s.media ?? [])].sort((a, b) => a.position - b.position) };
}

export type SpotListOptions = {
  terrain?: string;
  access?: string;
  minRating?: number;
  authorId?: string;
  limit?: number;
};

/** Widoczne miejscówki z ustawioną pozycją (RLS ukrywa treści ukryte przez moderację). */
export async function listSpots(db: DbClient, o: SpotListOptions = {}): Promise<SpotSummary[]> {
  let q = db.from("spots").select(SUMMARY).is("hidden_at", null).not("public_lat", "is", null);
  if (o.terrain) q = q.eq("terrain", o.terrain);
  if (o.access) q = q.eq("access", o.access);
  if (o.minRating) q = q.gte("rating_avg", o.minRating);
  if (o.authorId) q = q.eq("author_id", o.authorId);
  const { data, error } = await q.order("created_at", { ascending: false }).order("id").limit(o.limit ?? 500);
  if (error) throw error;
  return ((data ?? []) as unknown as SpotSummary[]).map(normalize);
}

export async function getSpot(db: DbClient, id: string): Promise<SpotDetail | null> {
  const { data, error } = await db.from("spots").select(DETAIL).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? normalize(data as unknown as SpotDetail) : null;
}

/** Dokładna lokalizacja: zwraca dane tylko autorowi (RLS); dla innych null. */
export async function getSpotExactLocation(db: DbClient, spotId: string): Promise<{ lat: number; lng: number } | null> {
  const { data, error } = await db.from("spot_locations").select("lat, lng").eq("spot_id", spotId).maybeSingle();
  if (error) throw error;
  return data ? { lat: Number(data.lat), lng: Number(data.lng) } : null;
}

export async function getViewerSpotState(
  db: DbClient,
  userId: string,
  spotId: string,
): Promise<{ rating: number | null; bookmarked: boolean }> {
  const [r, b] = await Promise.all([
    db.from("spot_ratings").select("rating").eq("user_id", userId).eq("spot_id", spotId).maybeSingle(),
    db.from("bookmarks").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("spot_id", spotId),
  ]);
  if (r.error) throw r.error;
  if (b.error) throw b.error;
  return { rating: r.data?.rating ?? null, bookmarked: (b.count ?? 0) > 0 };
}

export async function listBookmarkedSpots(db: DbClient, userId: string, limit = 50): Promise<SpotSummary[]> {
  const { data, error } = await db
    .from("bookmarks")
    .select(`created_at, spot:spots(${SUMMARY})`)
    .eq("user_id", userId)
    .not("spot_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data ?? []) as unknown as { spot: SpotSummary | null }[])
    .map((r) => r.spot)
    .filter((s): s is SpotSummary => !!s)
    .map(normalize);
}

/** Miejscówki autora (także bez pozycji i ukryte, jeśli ogląda autor). */
export async function listSpotsByAuthor(db: DbClient, authorId: string, limit = 50): Promise<SpotSummary[]> {
  const { data, error } = await db
    .from("spots")
    .select(SUMMARY)
    .eq("author_id", authorId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data ?? []) as unknown as SpotSummary[]).map(normalize);
}
