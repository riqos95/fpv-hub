import { IMAGE_OUTPUT_TYPES, type ImageOutputType } from "@fpv/core";

type BlobCanvas = Pick<HTMLCanvasElement, "toBlob">;

function toBlob(canvas: BlobCanvas, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Koduje canvas do WebP, a gdy przeglądarka tego nie umie (Safari na iPhonie zwraca wtedy PNG), do JPEG.
 * `types` pozwala ponowić kodowanie w formacie wybranym za pierwszym razem (np. przy niższej jakości).
 */
export async function encodeCanvas(
  canvas: BlobCanvas,
  quality: number,
  types: readonly ImageOutputType[] = IMAGE_OUTPUT_TYPES,
): Promise<{ blob: Blob; type: ImageOutputType }> {
  for (const type of types) {
    const blob = await toBlob(canvas, type, quality);
    if (blob && blob.type === type) return { blob, type };
  }
  throw new Error("encode");
}
