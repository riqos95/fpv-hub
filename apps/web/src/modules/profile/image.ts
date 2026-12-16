import { AVATAR_LIMITS, centerSquareCrop } from "@fpv/core";

/**
 * Kompresja awatara w przeglądarce: kwadrat ze środka, 512 px, WebP.
 * Zmniejsza zużycie storage i transferu (plan Free) i usuwa metadane EXIF (np. GPS).
 */
export async function compressAvatar(file: File): Promise<Blob> {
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
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, AVATAR_LIMITS.outputType, AVATAR_LIMITS.quality),
    );
    if (!blob || blob.type !== AVATAR_LIMITS.outputType) throw new Error("encode");
    return blob;
  } finally {
    bitmap.close();
  }
}
