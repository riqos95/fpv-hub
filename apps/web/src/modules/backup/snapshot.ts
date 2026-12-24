import "server-only";
import type { ArticleDetail, ComponentCategory, ComponentDetail } from "@fpv/db";
import raw from "@/data/snapshot.json";

/** Zapisana kopia publicznych treści (scripts/snapshot.mjs). Zdjęć nie ma: leżą w tym samym Supabase. */
const categories = raw.categories as ComponentCategory[];
const byId = new Map(categories.map((c) => [c.id, c]));

export const snapshotCategories = categories;
export const snapshotArticles = raw.articles.map((a) => ({ ...a, author: null, author_id: null, comment_count: 0 })) as unknown as ArticleDetail[];
export const snapshotComponents = raw.components.map(({ category_id, ...c }) => ({
  ...c,
  category: byId.get(category_id) ?? null,
  image_path: null,
  image_thumb_path: null,
  status: "approved",
})) as unknown as ComponentDetail[];
