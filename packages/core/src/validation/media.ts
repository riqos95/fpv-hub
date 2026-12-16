/** Limity plików (oszczędność planu Free: 1 GB storage, 5 GB transferu). */
export const AVATAR_LIMITS = {
  maxInputBytes: 10 * 1024 * 1024, // plik wybrany przez użytkownika (przed kompresją)
  maxUploadBytes: 2 * 1024 * 1024, // po kompresji; zgodne z limitem bucketu "avatars"
  outputSize: 512, // px, kwadrat
  outputType: "image/webp",
  quality: 0.85,
  acceptedInputTypes: ["image/jpeg", "image/png", "image/webp"] as const,
} as const;

export function isAcceptedImageType(type: string): boolean {
  return (AVATAR_LIMITS.acceptedInputTypes as readonly string[]).includes(type);
}

/** Ścieżka awatara w buckecie: zawsze w folderze właściciela (wymuszane też przez RLS i CHECK w bazie). */
export function avatarObjectPath(userId: string, timestamp: number = Date.now()): string {
  return `${userId}/avatar-${timestamp}.webp`;
}

/** Wymiary przycięcia do kwadratu ze środka obrazu. */
export function centerSquareCrop(width: number, height: number): { sx: number; sy: number; size: number } {
  const size = Math.min(width, height);
  return { sx: Math.round((width - size) / 2), sy: Math.round((height - size) / 2), size };
}
