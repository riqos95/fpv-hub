import { AVATAR_LIMITS, centerSquareCrop, type ImageOutputType } from "@fpv/core";
import { encodeCanvas } from "@/lib/image-encode";

/**
 * Kompresja awatara w przeglądarce: kwadrat ze środka, 512 px, WebP (Safari na iPhonie: JPEG).
 * Zmniejsza zużycie storage i transferu (plan Free) i usuwa metadane EXIF (np. GPS).
 */
export async function compressAvatar(file: File): Promise<{ blob: Blob; type: ImageOutputType }> {
  const bitmap = await createImageBitmap(file);
  try {
    const { sx, sy, size } = centerSquareCrop(bitmap.width, bitmap.height);
    const out = Math.min(AVATAR_LIMITS.outputSize, size);
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, sx, sy, size, size, 0, 0, out, out);
    return await encodeCanvas(canvas, AVATAR_LIMITS.quality);
  } finally {
    bitmap.close();
  }
}
