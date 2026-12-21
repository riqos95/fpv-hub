import type { Tables } from "../types";
import type { AuthorSummary } from "./community";
import type { DbClient } from "./profiles";

export const BUILD_MEDIA_BUCKET = "build-media";

type Build = Tables<"builds">;
type BuildComponent = Tables<"build_components">;
type Component = Tables<"components">;

export type BuildSummary = Pick<
  Build,
  | "id"
  | "author_id"
  | "name"
  | "category"
  | "purpose"
  | "video_system"
  | "control_system"
  | "weight_g"
  | "est_cost_pln"
  | "rating_avg"
  | "rating_count"
  | "comment_count"
  | "copy_count"
  | "published_at"
  | "is_demo"
  | "hidden_at"
  | "created_at"
> & { author: AuthorSummary | null; media: BuildMediaItem[] };

export type BuildMediaItem = { id: string; path: string; thumb_path: string | null; position: number; width: number | null; height: number | null };

export type PartComponent = Pick<Component, "id" | "name" | "manufacturer" | "price_pln" | "is_demo" | "verified" | "specs"> & {
  category: { slug: string; name_pl: string; name_en: string } | null;
};

export type BuildPartRow = Pick<BuildComponent, "id" | "slot" | "quantity" | "price_pln" | "custom_name" | "notes" | "position"> & {
  component: PartComponent | null;
};

export type BuildDetail = BuildSummary &
  Pick<Build, "description" | "copied_from" | "hidden_reason" | "edited_at" | "updated_at"> & { parts: BuildPartRow[] };

const AUTHOR = "id, username, display_name, avatar_path, points";
const SUMMARY =
  "id, author_id, name, category, purpose, video_system, control_system, weight_g, est_cost_pln, rating_avg, rating_count, comment_count, copy_count, published_at, is_demo, hidden_at, created_at";
const BUILD_SELECT = `${SUMMARY}, author:profiles!builds_author_id_fkey(${AUTHOR}), media:build_media(id, path, thumb_path, position, width, height)`;
const PART_SELECT =
  "id, slot, quantity, price_pln, custom_name, notes, position, component:components(id, name, manufacturer, price_pln, is_demo, verified, specs, category:component_categories(slug, name_pl, name_en))";
const DETAIL_SELECT = `${BUILD_SELECT}, description, copied_from, hidden_reason, edited_at, updated_at, parts:build_components(${PART_SELECT})`;

function normalize<T extends BuildSummary>(b: T): T {
  return { ...b, media: [...(b.media ?? [])].sort((x, y) => x.position - y.position) };
}

function normalizeDetail(b: BuildDetail): BuildDetail {
  return { ...normalize(b), parts: [...(b.parts ?? [])].sort((x, y) => x.position - y.position) };
}

export type BuildListOptions = {
  category?: string;
  videoSystem?: string;
  purpose?: string;
  priceMin?: number;
  priceMax?: number;
  sort?: "new" | "top" | "price_asc" | "price_desc";
  authorId?: string;
  /** Tylko opublikowane (domyślnie). Szkice widzi wyłącznie autor (RLS). */
  publishedOnly?: boolean;
  page?: number;
  limit?: number;
};

/** Lista buildów z filtrami; RLS ukrywa cudze szkice i treści ukryte przez moderację. */
export async function listBuilds(db: DbClient, o: BuildListOptions = {}): Promise<{ builds: BuildSummary[]; total: number }> {
  const limit = o.limit ?? 24;
  const from = ((o.page ?? 1) - 1) * limit;
  let q = db.from("builds").select(BUILD_SELECT, { count: "exact" });
  if (o.publishedOnly !== false) q = q.not("published_at", "is", null).is("hidden_at", null);
  if (o.authorId) q = q.eq("author_id", o.authorId);
  if (o.category) q = q.eq("category", o.category);
  if (o.videoSystem) q = q.eq("video_system", o.videoSystem);
  if (o.purpose) q = q.eq("purpose", o.purpose);
  if (o.priceMin !== undefined) q = q.gte("est_cost_pln", o.priceMin);
  if (o.priceMax !== undefined) q = q.lte("est_cost_pln", o.priceMax);
  switch (o.sort) {
    case "top":
      q = q
        .order("rating_avg", { ascending: false, nullsFirst: false })
        .order("rating_count", { ascending: false })
        .order("published_at", { ascending: false });
      break;
    case "price_asc":
      q = q.order("est_cost_pln", { ascending: true, nullsFirst: false });
      break;
    case "price_desc":
      q = q.order("est_cost_pln", { ascending: false, nullsFirst: false });
      break;
    default:
      q = q.order("published_at", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false });
  }
  const { data, error, count } = await q.order("id").range(from, from + limit - 1);
  if (error) throw error;
  return { builds: ((data ?? []) as unknown as BuildSummary[]).map(normalize), total: count ?? 0 };
}

export async function getBuild(db: DbClient, id: string): Promise<BuildDetail | null> {
  const { data, error } = await db.from("builds").select(DETAIL_SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? normalizeDetail(data as unknown as BuildDetail) : null;
}

/** Buildy do porównania (w kolejności podanych id; niewidoczne są pomijane). */
export async function getBuildsForCompare(db: DbClient, ids: string[]): Promise<BuildDetail[]> {
  if (!ids.length) return [];
  const { data, error } = await db.from("builds").select(DETAIL_SELECT).in("id", ids);
  if (error) throw error;
  const rows = ((data ?? []) as unknown as BuildDetail[]).map(normalizeDetail);
  return ids.flatMap((id) => rows.filter((r) => r.id === id));
}

export async function countBuilds(db: DbClient, authorId: string): Promise<number> {
  const { count, error } = await db
    .from("builds")
    .select("id", { count: "exact", head: true })
    .eq("author_id", authorId)
    .not("published_at", "is", null)
    .is("hidden_at", null);
  if (error) throw error;
  return count ?? 0;
}

/** Ocena i zapis zalogowanego użytkownika dla buildu. */
export async function getViewerBuildState(
  db: DbClient,
  userId: string,
  buildId: string,
): Promise<{ rating: number | null; bookmarked: boolean }> {
  const [r, b] = await Promise.all([
    db.from("build_ratings").select("rating").eq("user_id", userId).eq("build_id", buildId).maybeSingle(),
    db.from("bookmarks").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("build_id", buildId),
  ]);
  if (r.error) throw r.error;
  if (b.error) throw b.error;
  return { rating: r.data?.rating ?? null, bookmarked: (b.count ?? 0) > 0 };
}

export async function listBookmarkedBuilds(db: DbClient, userId: string, limit = 50): Promise<BuildSummary[]> {
  const { data, error } = await db
    .from("bookmarks")
    .select(`created_at, build:builds(${BUILD_SELECT})`)
    .eq("user_id", userId)
    .not("build_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return ((data ?? []) as unknown as { build: BuildSummary | null }[])
    .map((r) => r.build)
    .filter((b): b is BuildSummary => !!b)
    .map(normalize);
}

/** Opublikowane buildy, w których użyto komponentu. */
export async function listBuildsUsingComponent(db: DbClient, componentId: string, limit = 12): Promise<BuildSummary[]> {
  const { data, error } = await db
    .from("build_components")
    .select(`build:builds!inner(${BUILD_SELECT})`)
    .eq("component_id", componentId)
    .not("build.published_at", "is", null)
    .is("build.hidden_at", null)
    .limit(limit * 2);
  if (error) throw error;
  const seen = new Set<string>();
  const out: BuildSummary[] = [];
  for (const row of (data ?? []) as unknown as { build: BuildSummary | null }[]) {
    if (!row.build || seen.has(row.build.id)) continue;
    seen.add(row.build.id);
    out.push(normalize(row.build));
  }
  return out.slice(0, limit);
}
