import { z } from "zod";

/** Uwagi od użytkowników („Zgłoś uwagę”). Te same limity sprawdza baza (CHECK + trigger). */
export const FEEDBACK_KINDS = ["idea", "bug", "other"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const FEEDBACK_LIMITS = { bodyMin: 5, bodyMax: 2000, pathMax: 200 } as const;

const PAGE_PATH = /^\/[A-Za-z0-9/_.~%-]*$/;

/** Ścieżka strony, z której przyszła uwaga: tylko względna ścieżka w obrębie serwisu, inaczej pomijana. */
export function sanitizeFeedbackPath(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const path = v.split(/[?#]/)[0] ?? "";
  if (path.startsWith("//") || path.length > FEEDBACK_LIMITS.pathMax || !PAGE_PATH.test(path)) return null;
  return path;
}

export const feedbackSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS, { error: "feedback.kind" }),
  body: z
    .string()
    .trim()
    .min(FEEDBACK_LIMITS.bodyMin, { error: "feedback.bodyShort" })
    .max(FEEDBACK_LIMITS.bodyMax, { error: "feedback.bodyLong" }),
  pagePath: z.unknown().optional().transform(sanitizeFeedbackPath),
});

export type FeedbackInput = z.input<typeof feedbackSchema>;
