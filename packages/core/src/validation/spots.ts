import { z } from "zod";

/** Rodzaje terenu (CHECK w `spots.terrain`). */
export const SPOT_TERRAINS = ["field", "forest", "urban", "industrial", "park", "beach", "mountain", "water", "other"] as const;
export type SpotTerrain = (typeof SPOT_TERRAINS)[number];

/** Dostępność (CHECK w `spots.access`). Opis autora, a nie informacja o legalności. */
export const SPOT_ACCESS = ["public", "permission", "restricted", "unknown"] as const;
export type SpotAccess = (typeof SPOT_ACCESS)[number];

export const SPOT_LIMITS = {
  nameMin: 3,
  nameMax: 100,
  descriptionMax: 3000,
  obstaclesMax: 500,
  imagesMax: 4,
  perDay: 10,
  mapMax: 500,
  pageSize: 30,
} as const;

/**
 * Rozmycie pozycji: siatka 0,02° szerokości × 0,03° długości (jak `private.public_position` w bazie).
 * W Polsce to komórka ok. 2,2 × 2 km, więc punkt na mapie może być do ~1,5 km od miejsca.
 */
export const SPOT_FUZZ = { latStep: 0.02, lngStep: 0.03, radiusM: 1500 } as const;

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;

/** Publiczna pozycja liczona tak samo jak w bazie (do podglądu w formularzu). */
export function publicPosition(lat: number, lng: number, hideExact: boolean): { lat: number; lng: number } {
  if (!hideExact) return { lat: round(lat, 5), lng: round(lng, 5) };
  return {
    lat: round(Math.round(lat / SPOT_FUZZ.latStep) * SPOT_FUZZ.latStep, 5),
    lng: round(Math.round(lng / SPOT_FUZZ.lngStep) * SPOT_FUZZ.lngStep, 5),
  };
}

/** Odczyt współrzędnych wklejonych jako „52.2297, 21.0122” (także z przecinkiem dziesiętnym i spacjami). */
export function parseLatLng(text: string): { lat: number; lng: number } | null {
  const m = /^\s*(-?\d{1,2}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)\s*$/.exec(text);
  if (!m) return null;
  const lat = Number(m[1]!.replace(",", "."));
  const lng = Number(m[2]!.replace(",", "."));
  if (!(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) return null;
  return { lat: round(lat, 6), lng: round(lng, 6) };
}

const coord = (max: number, key: string) =>
  z.union([z.number(), z.string()]).transform((v, ctx) => {
    const n = typeof v === "number" ? v : Number(v.replace(",", ".").trim());
    if (typeof v === "string" && !v.trim()) {
      ctx.addIssue({ code: "custom", message: "spot.location" });
      return z.NEVER;
    }
    if (!Number.isFinite(n) || Math.abs(n) > max) {
      ctx.addIssue({ code: "custom", message: key });
      return z.NEVER;
    }
    return round(n, 6);
  });

const optionalText = (max: number, key: string) =>
  z
    .string()
    .optional()
    .nullable()
    .transform((s) => (s ?? "").replace(/\r\n?/g, "\n").trim())
    .pipe(z.string().max(max, key))
    .transform((s) => s || null);

export const spotSchema = z.object({
  name: z
    .string()
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(SPOT_LIMITS.nameMin, "spot.nameLength").max(SPOT_LIMITS.nameMax, "spot.nameLength")),
  description: optionalText(SPOT_LIMITS.descriptionMax, "spot.descriptionTooLong"),
  obstacles: optionalText(SPOT_LIMITS.obstaclesMax, "spot.obstaclesTooLong"),
  terrain: z.enum(SPOT_TERRAINS, { error: "spot.terrain" }),
  access: z.enum(SPOT_ACCESS, { error: "spot.access" }),
  hideExact: z.boolean(),
  lat: coord(90, "spot.lat"),
  lng: coord(180, "spot.lng"),
});
export type SpotInput = z.input<typeof spotSchema>;
export type SpotData = z.output<typeof spotSchema>;

export const spotRatingSchema = z.object({
  spotId: z.uuid(),
  rating: z.number().int().min(1).max(5).nullable(),
});

// -----------------------------------------------------------------------------
// Filtry mapy (?terrain=&access=&rating=)
// -----------------------------------------------------------------------------
type Params = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export type SpotFilters = { terrain?: SpotTerrain; access?: SpotAccess; minRating?: number };

export function parseSpotParams(params: Params): SpotFilters {
  const terrain = first(params.terrain);
  const access = first(params.access);
  const rating = Number(first(params.rating));
  return {
    terrain: terrain && (SPOT_TERRAINS as readonly string[]).includes(terrain) ? (terrain as SpotTerrain) : undefined,
    access: access && (SPOT_ACCESS as readonly string[]).includes(access) ? (access as SpotAccess) : undefined,
    minRating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : undefined,
  };
}

/** Ścieżka zdjęcia w buckecie `spot-media`: `<autor>/<miejscówka>/<plik>` (wymuszane też przez RLS i trigger). */
export function spotImagePath(userId: string, spotId: string, ext: "webp" | "jpg", rand: string): string {
  return `${userId}/${spotId}/${rand}.${ext}`;
}
