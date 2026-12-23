import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { SEO_PAGES } from "@/lib/seo";
import { getSiteUrl } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";

// Raz na godzinę: roboty nie obciążają bazy (plan Free).
export const revalidate = 3600;
const MAX = 1000;

/**
 * Mapa strony dla wyszukiwarek: strony stałe, buildy, części i poradniki.
 * Celowo bez profili, postów i pojedynczych miejscówek (prywatność). Przykładowe buildy i części
 * też pomijamy; poradniki startowe zostają, bo to pełne teksty (na stronie mają oznaczenie).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = `${getSiteUrl()}/${routing.defaultLocale}`;
  const pages: MetadataRoute.Sitemap = Object.values(SEO_PAGES).map((path) => ({ url: `${base}${path}` }));
  const db = createPublicClient();
  if (!db) return pages;
  const [builds, components, articles] = await Promise.all([
    db.from("builds").select("id, updated_at").not("published_at", "is", null).is("hidden_at", null).eq("is_demo", false).order("published_at", { ascending: false }).limit(MAX),
    db.from("components").select("id, updated_at").eq("status", "approved").eq("is_demo", false).order("created_at", { ascending: false }).limit(MAX),
    db.from("articles").select("slug, updated_at").not("published_at", "is", null).order("published_at", { ascending: false }).limit(MAX),
  ]);
  // Błąd bazy: zgłaszamy go, żeby została poprzednia, pełna wersja mapy zamiast okrojonej.
  const failed = builds.error ?? components.error ?? articles.error;
  if (failed) {
    if (process.env.NEXT_PHASE === "phase-production-build") return pages;
    throw new Error(failed.message);
  }
  return [
    ...pages,
    ...(articles.data ?? []).map((a) => ({ url: `${base}/knowledge/${encodeURIComponent(a.slug)}`, lastModified: a.updated_at })),
    ...(builds.data ?? []).map((b) => ({ url: `${base}/builds/${b.id}`, lastModified: b.updated_at })),
    ...(components.data ?? []).map((c) => ({ url: `${base}/components/${c.id}`, lastModified: c.updated_at })),
  ];
}
