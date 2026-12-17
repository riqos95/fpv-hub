import { getArticleBySlug } from "@fpv/db";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Artykuł widoczny dla bieżącego użytkownika (RLS: szkice tylko dla redakcji). */
export const loadArticle = cache(async (slug: string) => {
  if (!SLUG.test(slug) || slug.length > 100) return null;
  const supabase = await createClient();
  return supabase ? getArticleBySlug(supabase, slug) : null;
});
