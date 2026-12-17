import { describe, expect, it } from "vitest";
import { categoryName } from "./components";
import { publicStorageUrl } from "./community";

describe("categoryName", () => {
  it("uses the interface language with Polish fallback", () => {
    expect(categoryName({ name_pl: "Silniki", name_en: "Motors" }, "en")).toBe("Motors");
    expect(categoryName({ name_pl: "Silniki", name_en: "" }, "en")).toBe("Silniki");
    expect(categoryName({ name_pl: "Silniki", name_en: "Motors" }, "pl")).toBe("Silniki");
    expect(categoryName(null, "pl")).toBe("");
  });
});

describe("publicStorageUrl", () => {
  it("encodes path segments", () => {
    expect(publicStorageUrl("https://x.supabase.co", "build-media", "u/b/0 a.webp")).toBe(
      "https://x.supabase.co/storage/v1/object/public/build-media/u/b/0%20a.webp",
    );
  });
});
