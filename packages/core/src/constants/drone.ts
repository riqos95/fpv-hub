/**
 * Stałe domenowe FPV. Identyfikatory są niezależne od języka:
 * etykiety pochodzą z plików tłumaczeń (np. `drone.category.whoop`).
 */
export const DRONE_CATEGORIES = [
  "whoop",
  "toothpick",
  "cinewhoop",
  "3inch",
  "5inch",
  "7inch",
  "long_range",
  "x_class",
  "other",
] as const;
export type DroneCategory = (typeof DRONE_CATEGORIES)[number];

export const VIDEO_SYSTEMS = ["analog", "dji", "walksnail", "hdzero", "other"] as const;
export type VideoSystem = (typeof VIDEO_SYSTEMS)[number];

export const CONTROL_LINKS = ["elrs", "crossfire", "tracer", "ghost", "frsky", "other"] as const;
export type ControlLink = (typeof CONTROL_LINKS)[number];

export const FLYING_STYLES = ["freestyle", "racing", "cinematic", "long_range", "micro", "other"] as const;
export type FlyingStyle = (typeof FLYING_STYLES)[number];

export const EXPERIENCE_LEVELS = ["beginner", "intermediate", "advanced", "expert"] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];
