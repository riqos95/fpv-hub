import type { Tables } from "../types";
import type { AuthorSummary } from "./community";
import type { DbClient } from "./profiles";

type Component = Tables<"components">;
type Review = Tables<"component_reviews">;

export type ComponentCategory = Pick<
  Tables<"component_categories">,
  "id" | "slug" | "name_pl" | "name_en" | "icon" | "spec_fields" | "position"
>;

export type ComponentSummary = Pick<
  Component,
  | "id"
  | "name"
  | "manufacturer"
  | "price_pln"
  | "is_demo"
  | "verified"
  | "rating_avg"
  | "review_count"
  | "image_path"
  | "image_thumb_path"
  | "specs"
  | "created_at"
  | "from_build"
> & {
  category: ComponentCategory | null;
  /** Mediana cen z opublikowanych buildów (gdy część jest w nich wyceniona). */
  build_price?: BuildPrice | null;
};

export type BuildPrice = { median: number; count: number };

export type ComponentDetail = ComponentSummary &
  Pick<Component, "description" | "compatibility" | "updated_at" | "source_url" | "status" | "rejection_reason" | "created_by">;

export type ComponentStatus = "pending" | "approved" | "rejected";

/** Zgłoszenie części (lista „moje zgłoszenia” i kolejka moderacji). */
export type ComponentSubmission = Pick<
  Component,
  | "id"
  | "name"
  | "manufacturer"
  | "source_url"
  | "price_pln"
  | "status"
  | "rejection_reason"
  | "description"
  | "specs"
  | "created_at"
  | "reviewed_at"
  | "created_by"
  | "image_path"
  | "image_thumb_path"
> & { category: ComponentCategory | null; author?: AuthorSummary | null };

export type ReviewWithAuthor = Pick<Review, "id" | "author_id" | "rating" | "body" | "edited_at" | "hidden_at" | "created_at"> & {
  author: AuthorSummary | null;
};

const AUTHOR = "id, username, display_name, avatar_path, points";
const CATEGORY = "id, slug, name_pl, name_en, icon, spec_fields, position";
const DETAIL_EXTRA = "description, compatibility, updated_at, source_url, status, rejection_reason, created_by";
const SUBMISSION = `id, name, manufacturer, source_url, price_pln, status, rejection_reason, description, specs, created_at, reviewed_at, created_by, image_path, image_thumb_path, category:component_categories(${CATEGORY})`;
const SUMMARY = `id, name, manufacturer, price_pln, is_demo, verified, rating_avg, review_count, image_path, image_thumb_path, specs, created_at, from_build`;

/**
 * Dołącza ceny z buildów (mediana cen podanych przez autorów opublikowanych buildów).
 * Błąd zapytania nie psuje listy: części zostają bez ceny z buildów.
 */
export async function attachBuildPrices<T extends { id: string }>(db: DbClient, rows: T[]): Promise<(T & { build_price: BuildPrice | null })[]> {
  if (!rows.length) return [];
  const { data } = await db.rpc("component_build_prices", { p_ids: rows.map((r) => r.id) });
  const prices = new Map((data ?? []).map((p) => [p.component_id, { median: Number(p.price_median), count: p.build_count }]));
  return rows.map((r) => ({ ...r, build_price: prices.get(r.id) ?? null }));
}

export async function listCategories(db: DbClient): Promise<ComponentCategory[]> {
  const { data, error } = await db.from("component_categories").select(CATEGORY).order("position").order("slug");
  if (error) throw error;
  return data ?? [];
}

export type ComponentListOptions = {
  /** Fraza już znormalizowana (bez znaków specjalnych filtrów PostgREST). */
  query?: string;
  categorySlug?: string;
  priceMin?: number;
  priceMax?: number;
  verifiedOnly?: boolean;
  sort?: "new" | "name" | "top" | "price_asc" | "price_desc";
  page?: number;
  limit?: number;
};

export async function listComponents(
  db: DbClient,
  o: ComponentListOptions = {},
): Promise<{ components: ComponentSummary[]; total: number }> {
  const limit = o.limit ?? 24;
  const from = ((o.page ?? 1) - 1) * limit;
  const categoryJoin = o.categorySlug ? `category:component_categories!inner(${CATEGORY})` : `category:component_categories(${CATEGORY})`;
  // Publiczna lista: tylko zatwierdzone (RLS pokazuje autorowi i staff także zgłoszenia).
  let q = db.from("components").select(`${SUMMARY}, ${categoryJoin}`, { count: "exact" }).eq("status", "approved");
  if (o.categorySlug) q = q.eq("category.slug", o.categorySlug);
  // Każde słowo w nazwie albo producencie: „Caddx Ratel” znajdzie „Ratel 2” producenta Caddx.
  for (const word of (o.query ?? "").split(/\s+/).filter(Boolean).slice(0, 5)) {
    q = q.or(`name.ilike.%${word}%,manufacturer.ilike.%${word}%`);
  }
  if (o.priceMin !== undefined) q = q.gte("price_pln", o.priceMin);
  if (o.priceMax !== undefined) q = q.lte("price_pln", o.priceMax);
  if (o.verifiedOnly) q = q.eq("verified", true);
  switch (o.sort) {
    case "name":
      q = q.order("name");
      break;
    case "top":
      q = q.order("rating_avg", { ascending: false, nullsFirst: false }).order("review_count", { ascending: false });
      break;
    case "price_asc":
      q = q.order("price_pln", { ascending: true, nullsFirst: false });
      break;
    case "price_desc":
      q = q.order("price_pln", { ascending: false, nullsFirst: false });
      break;
    default:
      q = q.order("created_at", { ascending: false });
  }
  const { data, error, count } = await q.order("id").range(from, from + limit - 1);
  if (error) throw error;
  return { components: await attachBuildPrices(db, (data ?? []) as unknown as ComponentSummary[]), total: count ?? 0 };
}

export async function getComponent(db: DbClient, id: string): Promise<ComponentDetail | null> {
  const { data, error } = await db
    .from("components")
    .select(`${SUMMARY}, ${DETAIL_EXTRA}, category:component_categories(${CATEGORY})`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [withPrice] = await attachBuildPrices(db, [data as unknown as ComponentDetail]);
  return withPrice ?? null;
}

export async function getComponentsForCompare(db: DbClient, ids: string[]): Promise<ComponentDetail[]> {
  if (!ids.length) return [];
  const { data, error } = await db
    .from("components")
    .select(`${SUMMARY}, ${DETAIL_EXTRA}, category:component_categories(${CATEGORY})`)
    .in("id", ids)
    .eq("status", "approved");
  if (error) throw error;
  const rows = await attachBuildPrices(db, (data ?? []) as unknown as ComponentDetail[]);
  return ids.flatMap((id) => rows.filter((r) => r.id === id));
}

/** Podpowiedzi do edytora buildu (wyszukiwanie po nazwie/producencie w kategorii). */
export async function searchComponentsForPicker(
  db: DbClient,
  o: { query?: string; categorySlug?: string | null; limit?: number },
): Promise<ComponentSummary[]> {
  const { components } = await listComponents(db, {
    query: o.query,
    categorySlug: o.categorySlug ?? undefined,
    sort: "name",
    limit: o.limit ?? 10,
  });
  return components;
}

export async function listComponentReviews(db: DbClient, componentId: string, limit = 100): Promise<ReviewWithAuthor[]> {
  const { data, error } = await db
    .from("component_reviews")
    .select(`id, author_id, rating, body, edited_at, hidden_at, created_at, author:profiles!component_reviews_author_id_fkey(${AUTHOR})`)
    .eq("component_id", componentId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as ReviewWithAuthor[];
}

export async function isComponentBookmarked(db: DbClient, userId: string, componentId: string): Promise<boolean> {
  const { count, error } = await db
    .from("bookmarks")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("component_id", componentId);
  if (error) throw error;
  return (count ?? 0) > 0;
}

export async function listBookmarkedComponents(db: DbClient, userId: string, limit = 50): Promise<ComponentSummary[]> {
  const { data, error } = await db
    .from("bookmarks")
    .select(`created_at, component:components(${SUMMARY}, category:component_categories(${CATEGORY}))`)
    .eq("user_id", userId)
    .not("component_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return attachBuildPrices(
    db,
    ((data ?? []) as unknown as { component: ComponentSummary | null }[]).map((r) => r.component).filter((c): c is ComponentSummary => !!c),
  );
}

/** Zgłoszenia części danej osoby (wszystkie statusy), od najnowszych. */
export async function listMyComponentSubmissions(db: DbClient, userId: string, limit = 50): Promise<ComponentSubmission[]> {
  const { data, error } = await db
    .from("components")
    .select(SUBMISSION)
    .eq("created_by", userId)
    .neq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as ComponentSubmission[];
}

/** Kolejka moderacji: oczekujące zgłoszenia (staff; RLS ukrywa je przed innymi), od najstarszych. */
export async function listPendingComponents(db: DbClient, limit = 100): Promise<ComponentSubmission[]> {
  const { data, error } = await db
    .from("components")
    .select(SUBMISSION)
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) throw error;
  const rows = (data ?? []) as unknown as ComponentSubmission[];
  // created_by wskazuje auth.users (bez relacji do profiles w API): autorów dociągamy osobno.
  const ids = [...new Set(rows.map((r) => r.created_by).filter((v): v is string => !!v))];
  if (!ids.length) return rows;
  const authors = await db.from("profiles").select(AUTHOR).in("id", ids);
  if (authors.error) throw authors.error;
  const byId = new Map((authors.data ?? []).map((a) => [a.id, a as AuthorSummary]));
  return rows.map((r) => ({ ...r, author: r.created_by ? (byId.get(r.created_by) ?? null) : null }));
}

export async function countPendingComponents(db: DbClient): Promise<number> {
  const { count, error } = await db.from("components").select("id", { count: "exact", head: true }).eq("status", "pending");
  if (error) throw error;
  return count ?? 0;
}

/** Nazwa kategorii w języku interfejsu (dane z bazy; brak tłumaczenia = polska nazwa). */
export function categoryName(c: Pick<ComponentCategory, "name_pl" | "name_en"> | null | undefined, locale: string): string {
  if (!c) return "";
  return locale === "en" ? c.name_en || c.name_pl : c.name_pl;
}

/** Co autor buildu podał przy części (tylko opublikowane, widoczne buildy). */
export type PartUse = { price: number | null; quantity: number; notes: string | null; build: { id: string; name: string } };

const USES = "build_components(price_pln, quantity, notes, build:builds(id, name, published_at, hidden_at))";
type UseRow = { price_pln: number | null; quantity: number; notes: string | null; build: { id: string; name: string; published_at: string | null; hidden_at: string | null } | null };

function publicUses(rows: UseRow[] | null | undefined): PartUse[] {
  return (rows ?? []).flatMap((u) =>
    u.build?.published_at && !u.build.hidden_at
      ? [{ price: u.price_pln === null ? null : Number(u.price_pln), quantity: u.quantity, notes: u.notes, build: { id: u.build.id, name: u.build.name } }]
      : [],
  );
}

export async function listPartUses(db: DbClient, componentId: string): Promise<PartUse[]> {
  const { data, error } = await db.from("components").select(USES).eq("id", componentId).maybeSingle();
  if (error) throw error;
  return publicUses((data as unknown as { build_components: UseRow[] } | null)?.build_components);
}

/** Części dodane z buildów i jeszcze niezweryfikowane (panel moderacji), z liczbą użyć. */
export type BuildPartComponent = ComponentSummary & { created_by: string | null; author: AuthorSummary | null; uses: number; details: PartUse[] };

export async function listUnverifiedBuildParts(db: DbClient, limit = 100): Promise<BuildPartComponent[]> {
  const { data, error } = await db
    .from("components")
    .select(`${SUMMARY}, created_by, category:component_categories(${CATEGORY}), ${USES}`)
    .eq("from_build", true)
    .eq("verified", false)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  const rows = (data ?? []) as unknown as (ComponentSummary & { created_by: string | null; build_components: UseRow[] })[];
  const ids = [...new Set(rows.map((r) => r.created_by).filter((v): v is string => !!v))];
  const authors = new Map<string, AuthorSummary>();
  if (ids.length) {
    const { data: profiles, error: pErr } = await db.from("profiles").select(AUTHOR).in("id", ids);
    if (pErr) throw pErr;
    for (const p of profiles ?? []) authors.set(p.id, p as AuthorSummary);
  }
  return rows.map(({ build_components, ...r }) => ({
    ...r,
    author: r.created_by ? (authors.get(r.created_by) ?? null) : null,
    uses: build_components?.length ?? 0,
    details: publicUses(build_components),
  }));
}

export async function countUnverifiedBuildParts(db: DbClient): Promise<number> {
  const { count, error } = await db
    .from("components")
    .select("id", { count: "exact", head: true })
    .eq("from_build", true)
    .eq("verified", false);
  if (error) throw error;
  return count ?? 0;
}
