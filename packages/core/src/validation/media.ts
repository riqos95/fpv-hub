/** Limity plików (oszczędność planu Free: 1 GB storage, 5 GB transferu). */
export const AVATAR_LIMITS = {
  maxInputBytes: 10 * 1024 * 1024, // plik wybrany przez użytkownika (przed kompresją)
  maxUploadBytes: 2 * 1024 * 1024, // po kompresji; zgodne z limitem bucketu "avatars"
  outputSize: 512, // px, kwadrat
  outputType: "image/webp", // preferowany; gdy przeglądarka nie koduje WebP: JPEG (IMAGE_OUTPUT_TYPES)
  quality: 0.85,
  acceptedInputTypes: ["image/jpeg", "image/png", "image/webp"] as const,
} as const;

export function isAcceptedImageType(type: string): boolean {
  return (AVATAR_LIMITS.acceptedInputTypes as readonly string[]).includes(type);
}

/**
 * Formaty zapisu zdjęć w kolejności preferencji. WebP jest najmniejszy, ale Safari na iPhonie
 * nie umie go zakodować z canvas (zwraca PNG), więc wtedy zapisujemy JPEG.
 */
export const IMAGE_OUTPUT_TYPES = ["image/webp", "image/jpeg"] as const;
export type ImageOutputType = (typeof IMAGE_OUTPUT_TYPES)[number];

const IMAGE_EXT: Record<ImageOutputType, "webp" | "jpg"> = { "image/webp": "webp", "image/jpeg": "jpg" };

/** Rozszerzenie pliku dla zakodowanego zdjęcia; null dla innych typów. */
export function imageExtension(type: string): "webp" | "jpg" | null {
  return (IMAGE_OUTPUT_TYPES as readonly string[]).includes(type) ? IMAGE_EXT[type as ImageOutputType] : null;
}

/** Ścieżka awatara w buckecie: zawsze w folderze właściciela (wymuszane też przez RLS i CHECK w bazie). */
export function avatarObjectPath(userId: string, timestamp: number = Date.now(), ext: "webp" | "jpg" = "webp"): string {
  return `${userId}/avatar-${timestamp}.${ext}`;
}

/** Wymiary przycięcia do kwadratu ze środka obrazu. */
export function centerSquareCrop(width: number, height: number): { sx: number; sy: number; size: number } {
  const size = Math.min(width, height);
  return { sx: Math.round((width - size) / 2), sy: Math.round((height - size) / 2), size };
}
