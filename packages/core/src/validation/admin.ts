import { z } from "zod";
import { specFieldSchema, type SpecField } from "./builds";

/**
 * Walidacja formularzy panelu admina. Ostateczne uprawnienia i ograniczenia egzekwuje baza
 * (RLS, CHECK, funkcje RPC); tu tylko czytelne komunikaty i odrzucenie śmieci przed zapytaniem.
 */

const trimmed = z.string().transform((s) => s.replace(/\r\n/g, "\n").trim());

/** Powód działania moderacji (zapisywany w audit logu i przy ukryciu treści). */
export const modReasonSchema = trimmed.pipe(z.string().min(3, "admin.reasonShort").max(500, "admin.reasonLong"));

/** Czas blokady konta: liczba dni albo „na stałe”. */
export const BAN_DURATIONS = ["1", "7", "30", "365", "permanent"] as const;
export type BanDuration = (typeof BAN_DURATIONS)[number];

export const banSchema = z.object({
  userId: z.uuid(),
  reason: modReasonSchema,
  duration: z.enum(BAN_DURATIONS),
});

/** Data wygaśnięcia blokady (null = na stałe). */
export function banExpiry(duration: BanDuration, now: Date = new Date()): string | null {
  if (duration === "permanent") return null;
  return new Date(now.getTime() + Number(duration) * 86_400_000).toISOString();
}

export const NEWS_LIMITS = { titleMin: 3, titleMax: 120, bodyMax: 1000, linkMax: 500 } as const;

export const newsSchema = z.object({
  title: trimmed.pipe(z.string().min(NEWS_LIMITS.titleMin, "admin.news.titleShort").max(NEWS_LIMITS.titleMax, "admin.news.titleLong")),
  body: trimmed.pipe(z.string().min(1, "admin.news.bodyRequired").max(NEWS_LIMITS.bodyMax, "admin.news.bodyLong")),
  linkUrl: trimmed
    .pipe(
      z
        .string()
        .max(NEWS_LIMITS.linkMax, "admin.news.linkInvalid")
        .refine((v) => v === "" || /^https:\/\/[^\s]+$/.test(v), "admin.news.linkInvalid"),
    )
    .optional()
    .transform((v) => (v ? v : null)),
  published: z.boolean(),
});
export type NewsInput = z.input<typeof newsSchema>;

const slugSchema = trimmed.pipe(z.string().regex(/^[a-z0-9-]{2,40}$/, "admin.category.slugInvalid"));
const nameSchema = trimmed.pipe(z.string().min(1, "admin.category.nameRequired").max(60, "admin.category.nameLong"));

export const articleCategorySchema = z.object({
  slug: slugSchema,
  namePl: nameSchema,
  nameEn: nameSchema,
  position: z.coerce.number().int("admin.category.position").min(0, "admin.category.position").max(9999, "admin.category.position"),
  isActive: z.boolean(),
});

/** Pola specyfikacji podawane jako JSON (tablica obiektów `specFieldSchema`), unikalne klucze. */
export const specFieldsJsonSchema = z.string().transform((raw, ctx): SpecField[] => {
  const text = raw.trim();
  if (text === "") return [];
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    ctx.addIssue({ code: "custom", message: "admin.category.specJson" });
    return z.NEVER;
  }
  const parsed = z.array(specFieldSchema).max(40).safeParse(value);
  if (!parsed.success) {
    ctx.addIssue({ code: "custom", message: "admin.category.specInvalid" });
    return z.NEVER;
  }
  const keys = parsed.data.map((f) => f.key);
  if (new Set(keys).size !== keys.length) {
    ctx.addIssue({ code: "custom", message: "admin.category.specDuplicate" });
    return z.NEVER;
  }
  return parsed.data;
});

export const componentCategorySchema = articleCategorySchema.extend({
  icon: trimmed
    .pipe(z.string().regex(/^([a-z0-9-]{1,40})?$/, "admin.category.iconInvalid"))
    .optional()
    .transform((v) => (v ? v : null)),
  specFields: specFieldsJsonSchema,
});

export const COMPONENT_FORM_LIMITS = {
  nameMax: 120,
  manufacturerMax: 80,
  descriptionMax: 5000,
  compatibilityMax: 2000,
  priceMax: 999_999,
  sourceUrlMax: 500,
  submissionDescriptionMax: 1000,
} as const;

/** Adres https bez spacji (źródło specyfikacji). Inne schematy (http, javascript:) są odrzucane. */
export function isHttpsUrl(v: string): boolean {
  // Host: etykiety z liter/cyfr/myślników rozdzielone kropkami (min. jedna kropka), opcjonalny port i ścieżka.
  return /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d{1,5})?(?:[/?#]\S*)?$/i.test(v);
}

const sourceUrl = trimmed.pipe(
  z
    .string()
    .max(COMPONENT_FORM_LIMITS.sourceUrlMax, "admin.component.sourceUrl")
    .refine((v) => v === "" || isHttpsUrl(v), "admin.component.sourceUrl"),
);

const optionalLong = (max: number, key: string) =>
  trimmed
    .pipe(z.string().max(max, key))
    .optional()
    .transform((v) => (v ? v : null));

/**
 * Komponent katalogu. `specs` to wartości z formularza (tekst) dla pól kategorii:
 * liczby są parsowane, „tak/nie” zamieniane na boolean, puste pomijane.
 */
export const componentFormSchema = z.object({
  categoryId: z.uuid("admin.component.category"),
  name: trimmed.pipe(z.string().min(1, "admin.component.nameRequired").max(COMPONENT_FORM_LIMITS.nameMax, "admin.component.nameLong")),
  manufacturer: trimmed.pipe(
    z.string().min(1, "admin.component.manufacturerRequired").max(COMPONENT_FORM_LIMITS.manufacturerMax, "admin.component.manufacturerLong"),
  ),
  pricePln: z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((v, ctx) => {
      if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return null;
      const n = typeof v === "number" ? v : Number(v.replace(",", ".").replace(/\s/g, ""));
      if (!Number.isFinite(n) || n < 0 || n > COMPONENT_FORM_LIMITS.priceMax) {
        ctx.addIssue({ code: "custom", message: "admin.component.price" });
        return z.NEVER;
      }
      return Math.round(n * 100) / 100;
    }),
  description: optionalLong(COMPONENT_FORM_LIMITS.descriptionMax, "admin.component.descriptionLong"),
  compatibility: optionalLong(COMPONENT_FORM_LIMITS.compatibilityMax, "admin.component.compatibilityLong"),
  sourceUrl: sourceUrl.optional().transform((v) => (v ? v : null)),
  isDemo: z.boolean(),
  verified: z.boolean(),
  specs: z.record(z.string(), z.union([z.string(), z.boolean(), z.number(), z.null()])).default({}),
});
export type ComponentFormInput = z.input<typeof componentFormSchema>;

/**
 * Zgłoszenie części przez użytkownika: bez zdjęcia i flag katalogu (status ustawia baza).
 * Link do źródła (strona producenta / oficjalna specyfikacja) jest obowiązkowy.
 */
export const componentSubmissionSchema = z.object({
  categoryId: z.uuid("admin.component.category"),
  name: componentFormSchema.shape.name,
  manufacturer: componentFormSchema.shape.manufacturer,
  sourceUrl: sourceUrl.pipe(z.string().min(1, "admin.component.sourceUrlRequired")),
  pricePln: componentFormSchema.shape.pricePln,
  description: optionalLong(COMPONENT_FORM_LIMITS.submissionDescriptionMax, "admin.component.submissionDescriptionLong"),
  specs: z.record(z.string(), z.union([z.string(), z.boolean(), z.number(), z.null()])).default({}),
});
export type ComponentSubmissionInput = z.input<typeof componentSubmissionSchema>;

/**
 * Zamienia wartości specyfikacji z formularza na JSON zgodny z polami kategorii.
 * Zwraca błąd z kluczem pola, gdy liczba jest niepoprawna. Klucze spoza kategorii są pomijane.
 */
export function buildSpecs(
  fields: readonly SpecField[],
  raw: Record<string, string | boolean | number | null>,
): { ok: true; specs: Record<string, string | number | boolean> } | { ok: false; field: string } {
  const specs: Record<string, string | number | boolean> = {};
  for (const f of fields) {
    const v = raw[f.key];
    if (v === null || v === undefined || v === "") continue;
    if (f.type === "boolean") {
      if (typeof v === "boolean") specs[f.key] = v;
      else if (v === "true" || v === "false") specs[f.key] = v === "true";
      else return { ok: false, field: f.key };
    } else if (f.type === "number") {
      const n = typeof v === "number" ? v : Number(String(v).replace(",", ".").trim());
      if (!Number.isFinite(n) || Math.abs(n) > 1e9) return { ok: false, field: f.key };
      specs[f.key] = n;
    } else {
      const s = String(v).trim().slice(0, 200);
      if (s) specs[f.key] = s;
    }
  }
  return { ok: true, specs };
}

/** Parametry adresu panelu: numer strony (od 1) i bezpieczny tekst wyszukiwania. */
export function adminPage(v: string | string[] | undefined): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1;
}
export function adminQuery(v: string | string[] | undefined, max = 60): string {
  const s = (Array.isArray(v) ? v[0] : v) ?? "";
  return s.trim().slice(0, max);
}

/** Zapytanie do wyszukiwarki: producent i nazwa bez powtórzenia producenta („caddx” + „caddx baby ratel 2”). */
export function partSearchQuery(manufacturer: string, name: string): string {
  const m = manufacturer.trim().replace(/\s+/g, " ");
  const n = name.trim().replace(/\s+/g, " ");
  return n.toLowerCase().startsWith(m.toLowerCase()) ? n : `${m} ${n}`.trim();
}

/** Gotowe wyszukiwania części w sklepach (zwykłe linki, bez płatnych API). */
export function partSearchLinks(manufacturer: string, name: string): { key: "google" | "shopping" | "allegro"; href: string }[] {
  const q = encodeURIComponent(partSearchQuery(manufacturer, name));
  if (!q) return [];
  return [
    { key: "google", href: `https://www.google.com/search?q=${q}` },
    { key: "shopping", href: `https://www.google.com/search?udm=28&q=${q}` },
    { key: "allegro", href: `https://allegro.pl/listing?string=${q}` },
  ];
}

export type BuildPartUse = { price: number | null; quantity: number; notes: string | null };

/**
 * Propozycja danych katalogowych z tego, co autorzy buildów podali przy części: mediana cen za sztukę,
 * notatki jako opis i KV, jeśli jest wpisane w nazwie. Niczego nie dopowiada; decyduje owner w formularzu.
 */
export function partDataFromBuilds(name: string, categorySlug: string | undefined, uses: readonly BuildPartUse[]): {
  pricePln: number | null;
  description: string | null;
  specs: Record<string, string>;
} {
  const prices = uses.map((u) => u.price).filter((p): p is number => p !== null).sort((a, b) => a - b);
  const mid = Math.floor(prices.length / 2);
  const median = !prices.length ? null : prices.length % 2 ? prices[mid]! : (prices[mid - 1]! + prices[mid]!) / 2;
  const notes = [...new Set(uses.map((u) => u.notes?.trim()).filter((n): n is string => !!n))];
  const kv = categorySlug === "motors" ? /(?:^|[^\d.,])(\d{3,5})\s*kv(?![a-z])/i.exec(name)?.[1] : undefined;
  return {
    pricePln: median === null ? null : Math.round(median * 100) / 100,
    description: notes.length ? notes.join("\n\n") : null,
    specs: kv ? { kv } : {},
  };
}
