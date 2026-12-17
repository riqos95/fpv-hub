/**
 * Stałe domenowe FPV. Identyfikatory są niezależne od języka:
 * etykiety pochodzą z plików tłumaczeń (np. `drone.category.whoop`).
 */
/** Kategorie (rozmiary) buildów: zgodne z CHECK w tabeli `builds`. */
export const DRONE_CATEGORIES = [
  "whoop",
  "toothpick",
  "cinewhoop",
  "3inch",
  "4inch",
  "5inch",
  "6inch",
  "7inch",
  "long_range",
  "other",
] as const;
export type DroneCategory = (typeof DRONE_CATEGORIES)[number];

export const VIDEO_SYSTEMS = ["analog", "dji_o3", "dji_o4", "walksnail", "hdzero", "other"] as const;
export type VideoSystem = (typeof VIDEO_SYSTEMS)[number];

export const CONTROL_LINKS = ["elrs", "crossfire", "tracer", "ghost", "frsky", "other"] as const;
export type ControlLink = (typeof CONTROL_LINKS)[number];

/** Przeznaczenie buildu (CHECK w tabeli `builds`). */
export const BUILD_PURPOSES = ["freestyle", "racing", "cinematic", "long_range", "indoor", "learning", "other"] as const;
export type BuildPurpose = (typeof BUILD_PURPOSES)[number];

export const FLYING_STYLES = ["freestyle", "racing", "cinematic", "long_range", "micro", "other"] as const;
export type FlyingStyle = (typeof FLYING_STYLES)[number];

export const EXPERIENCE_LEVELS = ["beginner", "intermediate", "advanced", "expert"] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];
