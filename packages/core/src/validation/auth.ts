import { z } from "zod";
import { EXPERIENCE_LEVELS, FLYING_STYLES } from "../constants/drone";

/**
 * Schematy walidacji współdzielone przez web i aplikacje natywne.
 * Komunikaty błędów to KLUCZE tłumaczeń (np. "username.invalid"), nie teksty.
 * Reguły odpowiadają ograniczeniom w bazie (migracja security_foundation).
 */

export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
export const PASSWORD_MIN_LENGTH = 10;
export const PROFILE_LIMITS = { displayName: 50, bio: 500, location: 80 } as const;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(USERNAME_PATTERN, { message: "username.invalid" });

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email({ message: "email.invalid" })).pipe(z.string().max(254, { message: "email.invalid" }));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, { message: "password.tooShort" })
  .max(72, { message: "password.tooLong" })
  .regex(/[a-zA-Z]/, { message: "password.needsLetter" })
  .regex(/[0-9]/, { message: "password.needsDigit" });

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { message: "password.required" }).max(72, { message: "password.tooLong" }),
});
export type SignInInput = z.infer<typeof signInSchema>;

export const signUpSchema = z
  .object({
    username: usernameSchema,
    email: emailSchema,
    password: passwordSchema,
    passwordConfirm: z.string(),
    acceptTerms: z.literal(true, { message: "terms.required" }),
  })
  .refine((v) => v.password === v.passwordConfirm, { message: "password.mismatch", path: ["passwordConfirm"] });
export type SignUpInput = z.infer<typeof signUpSchema>;

export const resetPasswordSchema = z
  .object({ password: passwordSchema, passwordConfirm: z.string() })
  .refine((v) => v.password === v.passwordConfirm, { message: "password.mismatch", path: ["passwordConfirm"] });

export const totpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, { message: "totp.invalid" });

/** Pusty string z formularza → null (pole wyczyszczone). */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: "text.tooLong" })
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.enum(values, { message: "option.invalid" }), z.literal("")])
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

export const profileUpdateSchema = z.object({
  username: usernameSchema,
  displayName: optionalText(PROFILE_LIMITS.displayName),
  bio: optionalText(PROFILE_LIMITS.bio),
  location: optionalText(PROFILE_LIMITS.location),
  experienceLevel: optionalEnum(EXPERIENCE_LEVELS),
  favoriteStyle: optionalEnum(FLYING_STYLES),
});
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

/** Bezpieczne przekierowanie po logowaniu: tylko ścieżki względne w obrębie aplikacji. */
export function safeRedirectPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\r\n]/.test(value)) return fallback;
  return value;
}

/** Zamienia błędy zod na mapę pole → klucz komunikatu (pierwszy błąd pola). */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
