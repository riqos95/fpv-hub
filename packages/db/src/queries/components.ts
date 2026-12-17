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
  | "specs"
  | "created_at"
> & { category: ComponentCategory | null };

export type ComponentDetail = ComponentSummary & Pick<Component, "description" | "compatibility" | "updated_at">;

export type ReviewWithAuthor = Pick<Review, "id" | "author_id" | "rating" | "body" | "edited_at" | "hidden_at" | "created_at"> & {
  author: AuthorSummary | null;
};

const AUTHOR = "id, username, display_name, avatar_path";
const CATEGORY = "id, slug, name_pl, name_en, icon, spec_fields, position";
const SUMMARY = `id, name, manufacturer, price_pln, is_demo, verified, rating_avg, review_count, image_path, specs, created_at`;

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
  let q = db.from("components").select(`${SUMMARY}, ${categoryJoin}`, { count: "exact" });
  if (o.categorySlug) q = q.eq("category.slug", o.categorySlug);
  if (o.query) q = q.or(`name.ilike.%${o.query}%,manufacturer.ilike.%${o.query}%`);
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
  return { components: (data ?? []) as unknown as ComponentSummary[], total: count ?? 0 };
}

export async function getComponent(db: DbClient, id: string): Promise<ComponentDetail | null> {
  const { data, error } = await db
    .from("components")
    .select(`${SUMMARY}, description, compatibility, updated_at, category:component_categories(${CATEGORY})`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as ComponentDetail) ?? null;
}

export async function getComponentsForCompare(db: DbClient, ids: string[]): Promise<ComponentDetail[]> {
  if (!ids.length) return [];
  const { data, error } = await db
    .from("components")
    .select(`${SUMMARY}, description, compatibility, updated_at, category:component_categories(${CATEGORY})`)
    .in("id", ids);
  if (error) throw error;
  const rows = (data ?? []) as unknown as ComponentDetail[];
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
  return ((data ?? []) as unknown as { component: ComponentSummary | null }[])
    .map((r) => r.component)
    .filter((c): c is ComponentSummary => !!c);
}

/** Nazwa kategorii w języku interfejsu (dane z bazy; brak tłumaczenia = polska nazwa). */
export function categoryName(c: Pick<ComponentCategory, "name_pl" | "name_en"> | null | undefined, locale: string): string {
  if (!c) return "";
  return locale === "en" ? c.name_en || c.name_pl : c.name_pl;
}
