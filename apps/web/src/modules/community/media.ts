import {
  imageExtension,
  needsThumbnail,
  POST_MEDIA_LIMITS,
  scaleToFit,
  THUMBNAIL_LIMITS,
  thumbnailPath,
  type ImageOutputType,
} from "@fpv/core";
import { encodeCanvas } from "@/lib/image-encode";

export type EncodedImage = { blob: Blob; type: ImageOutputType; width: number; height: number };

function drawScaled(bitmap: ImageBitmap, maxSide: number): HTMLCanvasElement {
  const { width, height } = scaleToFit(bitmap.width, bitmap.height, maxSide);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  return canvas;
}

/** Koduje canvas; jeśli wynik przekracza limit, obniża jakość w tym samym formacie. */
export async function encodeWithin(canvas: HTMLCanvasElement, quality: number, maxBytes: number): Promise<EncodedImage> {
  let q = quality;
  let out = await encodeCanvas(canvas, q);
  for (let i = 0; i < 3 && out.blob.size > maxBytes; i++) {
    q -= 0.15;
    out = await encodeCanvas(canvas, q, [out.type]);
  }
  if (out.blob.size > maxBytes) throw new Error("tooLarge");
  return { blob: out.blob, type: out.type, width: canvas.width, height: canvas.height };
}

/**
 * Zmniejsza zdjęcie w przeglądarce (dłuższy bok do 1600 px) i zapisuje jako WebP
 * (albo JPEG, gdy przeglądarka nie koduje WebP, np. Safari na iPhonie).
 * Rysowanie na canvas usuwa metadane EXIF (np. położenie GPS).
 * `thumbnail: true` — dodatkowo miniatura 640 px do list i kart (null, gdy zdjęcie jest mniejsze).
 */
export async function compressPostImage(
  file: File,
  options: { thumbnail?: boolean } = {},
): Promise<EncodedImage & { thumb: EncodedImage | null }> {
  const bitmap = await createImageBitmap(file);
  try {
    const main = await encodeWithin(
      drawScaled(bitmap, POST_MEDIA_LIMITS.imageMaxSide),
      POST_MEDIA_LIMITS.imageQuality,
      POST_MEDIA_LIMITS.imageMaxUploadBytes,
    );
    let thumb: EncodedImage | null = null;
    if (options.thumbnail && needsThumbnail(main.width, main.height)) {
      // Miniatura jest opcjonalna: jeśli się nie uda, zdjęcie i tak zostanie wysłane (karta pokaże oryginał).
      thumb = await encodeWithin(
        drawScaled(bitmap, THUMBNAIL_LIMITS.maxSide),
        THUMBNAIL_LIMITS.quality,
        THUMBNAIL_LIMITS.maxUploadBytes,
      ).catch(() => null);
    }
    return { ...main, thumb };
  } finally {
    bitmap.close();
  }
}

type StorageClient = { storage: { from(bucket: string): { upload(path: string, body: Blob, options: object): Promise<{ error: unknown }> } } };

/**
 * Wysyła zdjęcie i (jeśli jest) jego miniaturę obok, w tym samym folderze.
 * Zwraca ścieżki do zapisania w bazie; błąd wysyłki miniatury nie blokuje zdjęcia.
 */
export async function uploadImageWithThumb(
  supabase: StorageClient,
  bucket: string,
  path: string,
  image: EncodedImage & { thumb: EncodedImage | null },
): Promise<{ path: string; thumb_path: string | null }> {
  const opts = { upsert: false, cacheControl: "31536000" };
  const { error } = await supabase.storage.from(bucket).upload(path, image.blob, { ...opts, contentType: image.type });
  if (error) throw new Error("community.errors.upload");
  if (!image.thumb) return { path, thumb_path: null };
  const thumbPath = thumbnailPath(path, imageExtension(image.thumb.type) ?? "webp");
  const t = await supabase.storage.from(bucket).upload(thumbPath, image.thumb.blob, { ...opts, contentType: image.thumb.type });
  return { path, thumb_path: t.error ? null : thumbPath };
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
