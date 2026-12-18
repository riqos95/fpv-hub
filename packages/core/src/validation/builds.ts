import { z } from "zod";
import { BUILD_PURPOSES, CONTROL_LINKS, DRONE_CATEGORIES, VIDEO_SYSTEMS } from "../constants/drone";

/** Miejsca na części w buildzie (CHECK w `build_components.slot`), w kolejności wyświetlania. */
export const BUILD_SLOTS = [
  "frame",
  "fc",
  "esc",
  "motors",
  "props",
  "camera",
  "vtx",
  "receiver",
  "antenna",
  "gps",
  "battery",
  "other",
] as const;
export type BuildSlot = (typeof BUILD_SLOTS)[number];

/** Kategoria katalogu podpowiadana dla miejsca (slug z `component_categories`); null = dowolna. */
export const SLOT_CATEGORY: Record<BuildSlot, string | null> = {
  frame: "frames",
  fc: "flight-controllers",
  esc: "esc",
  motors: "motors",
  props: "props",
  camera: "cameras",
  vtx: "vtx",
  receiver: "receivers",
  antenna: "antennas",
  gps: "gps",
  battery: "batteries",
  other: null,
};

/** Domyślna ilość części w miejscu (np. 4 silniki). */
export const SLOT_DEFAULT_QTY: Partial<Record<BuildSlot, number>> = { motors: 4 };

export const BUILD_SORTS = ["new", "top", "price_asc", "price_desc"] as const;
export type BuildSort = (typeof BUILD_SORTS)[number];

export const COMPONENT_SORTS = ["new", "name", "top", "price_asc", "price_desc"] as const;
export type ComponentSort = (typeof COMPONENT_SORTS)[number];

export const BUILD_LIMITS = {
  nameMax: 100,
  descriptionMax: 5000,
  partsMax: 30,
  partNameMax: 120,
  partManufacturerMax: 80,
  partNotesMax: 300,
  quantityMax: 16,
  weightMaxG: 20000,
  priceMax: 99999.99,
  imagesMax: 4,
  pageSize: 24,
  compareMax: 3,
} as const;

export const COMPONENT_LIMITS = {
  pageSize: 24,
  reviewBodyMax: 2000,
  compareMax: 3,
  searchMax: 60,
} as const;

const optionalText = (max: number, key: string) =>
  z
    .string()
    .transform((s) => s.replace(/\r\n/g, "\n").trim())
    .pipe(z.string().max(max, key))
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

/** Liczba z formularza („12,5”, „”, null) → number | null. */
const optionalNumber = (min: number, max: number, key: string, integer = false) =>
  z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((v, ctx) => {
      if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return null;
      const n = typeof v === "number" ? v : Number(v.replace(",", ".").replace(/\s/g, ""));
      if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
        ctx.addIssue({ code: "custom", message: key });
        return z.NEVER;
      }
      return n;
    });

export const buildPartSchema = z
  .object({
    slot: z.enum(BUILD_SLOTS),
    componentId: z.uuid().nullable().optional().transform((v) => v ?? null),
    customName: optionalText(BUILD_LIMITS.partNameMax, "build.partNameTooLong"),
    /** Producent części spoza bazy: razem z nazwą trafia do bazy części. */
    manufacturer: optionalText(BUILD_LIMITS.partManufacturerMax, "build.manufacturerTooLong"),
    quantity: z.coerce.number().int().min(1, "build.quantity").max(BUILD_LIMITS.quantityMax, "build.quantity"),
    pricePln: optionalNumber(0, BUILD_LIMITS.priceMax, "build.price"),
    notes: optionalText(BUILD_LIMITS.partNotesMax, "build.notesTooLong"),
  })
  .refine((p) => p.componentId !== null || p.customName !== null, { message: "build.partRequired", path: ["customName"] })
  .refine((p) => p.componentId !== null || p.customName === null || p.manufacturer !== null, {
    message: "build.manufacturerRequired",
    path: ["manufacturer"],
  })
  .transform((p) => (p.componentId ? { ...p, customName: null, manufacturer: null } : p));
export type BuildPartInput = z.input<typeof buildPartSchema>;
export type BuildPart = z.output<typeof buildPartSchema>;

export const buildSchema = z.object({
  name: z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().min(1, "build.nameRequired").max(BUILD_LIMITS.nameMax, "build.nameTooLong")),
  category: z.enum(DRONE_CATEGORIES, { error: "build.category" }),
  purpose: z.enum(BUILD_PURPOSES, { error: "build.purpose" }),
  videoSystem: z.enum(VIDEO_SYSTEMS, { error: "build.videoSystem" }),
  controlSystem: z.enum(CONTROL_LINKS, { error: "build.controlSystem" }),
  weightG: optionalNumber(1, BUILD_LIMITS.weightMaxG, "build.weight", true),
  description: optionalText(BUILD_LIMITS.descriptionMax, "build.descriptionTooLong"),
  publish: z.boolean(),
  parts: z.array(buildPartSchema).max(BUILD_LIMITS.partsMax, "build.tooManyParts"),
});
export type BuildInput = z.input<typeof buildSchema>;
export type BuildData = z.output<typeof buildSchema>;

export const ratingSchema = z.object({
  buildId: z.uuid(),
  rating: z.number().int().min(1).max(5).nullable(),
});

export const reviewSchema = z.object({
  componentId: z.uuid(),
  rating: z.number({ error: "review.rating" }).int().min(1, "review.rating").max(5, "review.rating"),
  body: optionalText(COMPONENT_LIMITS.reviewBodyMax, "review.bodyTooLong"),
});

/**
 * Szacowany koszt buildu: suma (cena części albo cena z katalogu) × ilość.
 * Części bez ceny są pomijane i liczone osobno, żeby było widać, że szacunek jest niepełny.
 * Ta sama reguła działa w bazie (`private.recalc_build_cost`).
 */
export function estimateBuildCost(
  parts: readonly { quantity: number; pricePln?: number | null; catalogPricePln?: number | null }[],
): { total: number | null; priced: number; unpriced: number } {
  let total = 0;
  let priced = 0;
  let unpriced = 0;
  for (const p of parts) {
    const unit = p.pricePln ?? p.catalogPricePln ?? null;
    if (unit === null) {
      unpriced++;
      continue;
    }
    priced++;
    total += unit * p.quantity;
  }
  return { total: priced ? Math.round(total * 100) / 100 : null, priced, unpriced };
}

// -----------------------------------------------------------------------------
// Pola specyfikacji kategorii (dane z `component_categories.spec_fields`).
// -----------------------------------------------------------------------------
export const specFieldSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]{1,40}$/),
  type: z.enum(["number", "text", "boolean"]),
  unit: z.string().max(10).optional(),
  label: z.object({ pl: z.string().min(1).max(60), en: z.string().min(1).max(60) }),
});
export type SpecField = z.infer<typeof specFieldSchema>;

/** Bezpieczny odczyt pól z bazy: niepoprawne wpisy są pomijane (karta produktu się nie psuje). */
export function parseSpecFields(raw: unknown): SpecField[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((f) => {
    const r = specFieldSchema.safeParse(f);
    return r.success ? [r.data] : [];
  });
}

/** Wartość specyfikacji do wyświetlenia; null, gdy brak lub typ się nie zgadza. */
export function formatSpecValue(
  field: SpecField,
  value: unknown,
  locale: string,
  labels: { yes: string; no: string },
): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (field.type === "boolean") return typeof value === "boolean" ? (value ? labels.yes : labels.no) : null;
  if (field.type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
    if (!field.unit) return n;
    return field.unit === '"' || field.unit === "°" ? `${n}${field.unit}` : `${n} ${field.unit}`;
  }
  return typeof value === "string" ? value : null;
}

// -----------------------------------------------------------------------------
// Parametry adresu (filtry, porównywarka).
// -----------------------------------------------------------------------------
type Params = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const pick = <T extends string>(list: readonly T[], v: string | undefined): T | undefined =>
  v && (list as readonly string[]).includes(v) ? (v as T) : undefined;
function price(v: string | undefined): number | undefined {
  if (!v) return undefined;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000 ? n : undefined;
}
function page(v: string | undefined): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 500 ? n : 1;
}

export type BuildFilters = {
  category?: (typeof DRONE_CATEGORIES)[number];
  videoSystem?: (typeof VIDEO_SYSTEMS)[number];
  purpose?: (typeof BUILD_PURPOSES)[number];
  priceMin?: number;
  priceMax?: number;
  sort: BuildSort;
  page: number;
};

export function parseBuildFilters(sp: Params): BuildFilters {
  return {
    category: pick(DRONE_CATEGORIES, first(sp.category)),
    videoSystem: pick(VIDEO_SYSTEMS, first(sp.video)),
    purpose: pick(BUILD_PURPOSES, first(sp.purpose)),
    priceMin: price(first(sp.min)),
    priceMax: price(first(sp.max)),
    sort: pick(BUILD_SORTS, first(sp.sort)) ?? "new",
    page: page(first(sp.page)),
  };
}

export type ComponentFilters = {
  q?: string;
  category?: string;
  priceMin?: number;
  priceMax?: number;
  verifiedOnly: boolean;
  sort: ComponentSort;
  page: number;
};

export function parseComponentFilters(sp: Params): ComponentFilters {
  const q = first(sp.q)?.trim().slice(0, COMPONENT_LIMITS.searchMax);
  const category = first(sp.category);
  return {
    q: q && q.length >= 2 ? q : undefined,
    category: category && /^[a-z0-9-]{2,40}$/.test(category) ? category : undefined,
    priceMin: price(first(sp.min)),
    priceMax: price(first(sp.max)),
    verifiedOnly: first(sp.verified) === "1",
    sort: pick(COMPONENT_SORTS, first(sp.sort)) ?? "new",
    page: page(first(sp.page)),
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lista identyfikatorów z adresu (`?ids=a,b,c`): tylko UUID, bez powtórzeń, maks. `max`. */
export function parseIdList(raw: string | string[] | undefined, max: number): string[] {
  const values = (Array.isArray(raw) ? raw.join(",") : (raw ?? "")).split(",").map((s) => s.trim().toLowerCase());
  return [...new Set(values.filter((v) => UUID_RE.test(v)))].slice(0, max);
}

/** Czy wartości w wierszu porównania się różnią (do wyróżnienia różnic). */
export function valuesDiffer(values: readonly (string | number | null | undefined)[]): boolean {
  return new Set(values.map((v) => (v === undefined || v === "" ? null : v))).size > 1;
}
