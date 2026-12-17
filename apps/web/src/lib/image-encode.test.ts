import { describe, expect, it } from "vitest";
import { encodeCanvas } from "./image-encode";

/** Canvas, który umie zakodować tylko podane typy; dla innych zwraca PNG (jak Safari). */
function fakeCanvas(supported: string[]) {
  const calls: string[] = [];
  return {
    calls,
    toBlob(cb: (b: Blob | null) => void, type?: string) {
      calls.push(type ?? "");
      cb(new Blob(["x"], { type: type && supported.includes(type) ? type : "image/png" }));
    },
  };
}

describe("encodeCanvas", () => {
  it("prefers WebP when supported", async () => {
    const c = fakeCanvas(["image/webp", "image/jpeg"]);
    const out = await encodeCanvas(c, 0.8);
    expect(out.type).toBe("image/webp");
    expect(c.calls).toEqual(["image/webp"]);
  });

  it("falls back to JPEG when WebP encoding is unsupported (iPhone Safari)", async () => {
    const c = fakeCanvas(["image/jpeg"]);
    const out = await encodeCanvas(c, 0.8);
    expect(out.type).toBe("image/jpeg");
    expect(out.blob.type).toBe("image/jpeg");
    expect(c.calls).toEqual(["image/webp", "image/jpeg"]);
  });

  it("fails when neither format can be produced", async () => {
    await expect(encodeCanvas(fakeCanvas([]), 0.8)).rejects.toThrow("encode");
  });
});
