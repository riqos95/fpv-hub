import { z } from "zod";
import { USER_POST_CATEGORIES, REACTION_KINDS, REPORT_REASONS, REPORT_TARGETS, COMMUNITY_LIMITS } from "../constants/community";

const trimmed = (max: number, key: string) =>
  z
    .string()
    .transform((s) => s.replace(/\r\n/g, "\n").trim())
    .pipe(z.string().min(1, `${key}.required`).max(max, `${key}.tooLong`));

export const postCreateSchema = z.object({
  category: z.enum(USER_POST_CATEGORIES, { error: "post.category" }),
  body: trimmed(COMMUNITY_LIMITS.postBodyMax, "post.body"),
});

export const postUpdateSchema = z.object({
  postId: z.uuid(),
  category: z.enum(USER_POST_CATEGORIES, { error: "post.category" }),
  body: trimmed(COMMUNITY_LIMITS.postBodyMax, "post.body"),
});

/** Komentarz pod postem, buildem, artykułem albo miejscówką (dokładnie jeden cel). */
export const commentSchema = z
  .object({
    postId: z.uuid().optional(),
    buildId: z.uuid().optional(),
    articleId: z.uuid().optional(),
    spotId: z.uuid().optional(),
    parentId: z.uuid().nullable().optional(),
    body: trimmed(COMMUNITY_LIMITS.commentBodyMax, "comment.body"),
  })
  .refine((c) => [c.postId, c.buildId, c.articleId, c.spotId].filter(Boolean).length === 1, {
    message: "comment.target",
    path: ["postId"],
  });

export const reportSchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.uuid(),
  reason: z.enum(REPORT_REASONS, { error: "report.reason" }),
  details: z
    .string()
    .trim()
    .max(COMMUNITY_LIMITS.reportDetailsMax, "report.detailsTooLong")
    .optional()
    .transform((v) => (v ? v : null)),
});

export const reactionSchema = z.object({
  postId: z.uuid().optional(),
  commentId: z.uuid().optional(),
  kind: z.enum(REACTION_KINDS).nullable(),
});

/** Zapytanie wyszukiwarki użytkowników: przycięte, bez znaków specjalnych LIKE. */
export function normalizeUserSearch(input: string | null | undefined): string | null {
  const q = (input ?? "").trim().toLowerCase().slice(0, COMMUNITY_LIMITS.searchMax);
  if (q.length < COMMUNITY_LIMITS.searchMin) return null;
  return q.replace(/[\\%_,()]/g, (c) => (c === "\\" || c === "%" || c === "_" ? `\\${c}` : " ")).trim() || null;
}

/** Kursor stronicowania „najnowsze”: data publikacji + id (stabilny przy równych datach). */
export function encodeFeedCursor(publishedAt: string, id: string): string {
  return `${publishedAt}|${id}`;
}

export function decodeFeedCursor(cursor: string | null | undefined): { publishedAt: string; id: string } | null {
  if (!cursor) return null;
  const [publishedAt, id] = cursor.split("|");
  if (!publishedAt || !id || Number.isNaN(Date.parse(publishedAt))) return null;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return { publishedAt, id };
}
