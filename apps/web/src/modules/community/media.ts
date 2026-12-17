import { POST_MEDIA_LIMITS, scaleToFit, type ImageOutputType } from "@fpv/core";
import { encodeCanvas } from "@/lib/image-encode";

/**
 * Zmniejsza zdjęcie w przeglądarce (dłuższy bok do 1600 px) i zapisuje jako WebP
 * (albo JPEG, gdy przeglądarka nie koduje WebP, np. Safari na iPhonie).
 * Rysowanie na canvas usuwa metadane EXIF (np. położenie GPS).
 */
export async function compressPostImage(file: File): Promise<{ blob: Blob; type: ImageOutputType; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = scaleToFit(bitmap.width, bitmap.height, POST_MEDIA_LIMITS.imageMaxSide);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, width, height);
    let quality: number = POST_MEDIA_LIMITS.imageQuality;
    let out = await encodeCanvas(canvas, quality);
    // Jeśli wynik przekracza limit, obniżamy jakość w tym samym formacie (rzadkie przy 1600 px).
    for (let i = 0; i < 3 && out.blob.size > POST_MEDIA_LIMITS.imageMaxUploadBytes; i++) {
      quality -= 0.15;
      out = await encodeCanvas(canvas, quality, [out.type]);
    }
    if (out.blob.size > POST_MEDIA_LIMITS.imageMaxUploadBytes) throw new Error("tooLarge");
    return { blob: out.blob, type: out.type, width, height };
  } finally {
    bitmap.close();
  }
}

/**
 * Czas trwania i wymiary filmu odczytane z metadanych (bez wysyłania na serwer).
 * Gdy przeglądarka nie zna kodeka (np. niektóre pliki MOV), zwraca NaN: limit rozmiaru i tak obowiązuje.
 */
export function readVideoInfo(file: File): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    const done = () => URL.revokeObjectURL(url);
    video.onloadedmetadata = () => {
      done();
      resolve({ duration: video.duration, width: video.videoWidth, height: video.videoHeight });
    };
    video.onerror = () => {
      done();
      resolve({ duration: Number.NaN, width: 0, height: 0 });
    };
    video.src = url;
  });
}
