import { z } from "zod";
import { slugify } from "../markdown/markdown";

/** Poziomy trudności (CHECK w `articles.level`). */
export const ARTICLE_LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type ArticleLevel = (typeof ARTICLE_LEVELS)[number];

/** Kategoria z ostrzeżeniem prawnym (aktualne prawo i oficjalne źródła). */
export const REGULATIONS_CATEGORY = "regulations";

export const ARTICLE_LIMITS = {
  titleMin: 3,
  titleMax: 160,
  excerptMax: 300,
  bodyMax: 50000,
  slugMin: 3,
  slugMax: 100,
  pageSize: 20,
  searchMin: 2,
  searchMax: 60,
  imagesPerDay: 50,
} as const;

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const articleSchema = z
  .object({
    title: z
      .string()
      .transform((s) => s.replace(/\s+/g, " ").trim())
      .pipe(z.string().min(ARTICLE_LIMITS.titleMin, "article.titleLength").max(ARTICLE_LIMITS.titleMax, "article.titleLength")),
    slug: z
      .string()
      .optional()
      .nullable()
      .transform((s) => (s ?? "").trim().toLowerCase()),
    categoryId: z.uuid({ error: "article.category" }),
    level: z.enum(ARTICLE_LEVELS, { error: "article.level" }),
    excerpt: z
      .string()
      .optional()
      .nullable()
      .transform((s) => (s ?? "").replace(/\s+/g, " ").trim())
      .pipe(z.string().max(ARTICLE_LIMITS.excerptMax, "article.excerptTooLong"))
      .transform((s) => s || null),
    body: z
      .string()
      .transform((s) => s.replace(/\r\n?/g, "\n").trim())
      .pipe(z.string().min(1, "article.bodyRequired").max(ARTICLE_LIMITS.bodyMax, "article.bodyTooLong")),
    publish: z.boolean(),
  })
  .transform((a, ctx) => {
    // Pusty adres: tworzony z tytułu (polskie znaki → ASCII).
    const slug = a.slug || slugify(a.title, ARTICLE_LIMITS.slugMax);
    if (slug.length < ARTICLE_LIMITS.slugMin || slug.length > ARTICLE_LIMITS.slugMax || !SLUG_RE.test(slug)) {
      ctx.addIssue({ code: "custom", message: "article.slug", path: ["slug"] });
      return z.NEVER;
    }
    return { ...a, slug };
  });
export type ArticleInput = z.input<typeof articleSchema>;
export type ArticleData = z.output<typeof articleSchema>;

// -----------------------------------------------------------------------------
// Parametry listy (?category=&level=&q=&page=)
// -----------------------------------------------------------------------------
type Params = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export type KnowledgeFilters = {
  category?: string;
  level?: ArticleLevel;
  q?: string;
  page: number;
};

export function parseKnowledgeParams(params: Params): KnowledgeFilters {
  const category = first(params.category);
  const level = first(params.level);
  const q = (first(params.q) ?? "").replace(/\s+/g, " ").trim().slice(0, ARTICLE_LIMITS.searchMax);
  const page = Number.parseInt(first(params.page) ?? "1", 10);
  return {
    category: category && /^[a-z0-9-]{2,40}$/.test(category) ? category : undefined,
    level: level && (ARTICLE_LEVELS as readonly string[]).includes(level) ? (level as ArticleLevel) : undefined,
    q: q.length >= ARTICLE_LIMITS.searchMin ? q : undefined,
    page: Number.isFinite(page) && page >= 1 && page <= 500 ? page : 1,
  };
}

/** Ścieżka obrazu artykułu w buckecie `article-media` (folder autora, wymuszane też przez RLS). */
export function articleImagePath(userId: string, ext: "webp" | "jpg", rand: string): string {
  return `${userId}/${rand}.${ext}`;
}

/** Zajawka: własna albo pierwsze zdania treści (bez znaczników). */
export function articleExcerpt(excerpt: string | null | undefined, plainBody: string, max = 200): string {
  if (excerpt?.trim()) return excerpt.trim();
  if (plainBody.length <= max) return plainBody;
  return plainBody.slice(0, max).replace(/\s+\S*$/, "") + "…";
}
