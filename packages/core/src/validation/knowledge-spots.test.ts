import { describe, expect, it } from "vitest";
import { articleExcerpt, articleSchema, parseKnowledgeParams } from "./knowledge";
import { parseLatLng, parseSpotParams, publicPosition, spotSchema } from "./spots";

const cat = "6f1c3b2a-1d2e-4f3a-9b8c-7d6e5f4a3b2c";

describe("articleSchema", () => {
  it("derives slug from the title", () => {
    const r = articleSchema.parse({ title: "  Łączenie  ExpressLRS ", categoryId: cat, level: "beginner", body: "x\r\n", publish: false });
    expect(r).toMatchObject({ title: "Łączenie ExpressLRS", slug: "laczenie-expresslrs", body: "x", excerpt: null });
  });
  it("validates explicit slug, lengths and level", () => {
    const base = { title: "Tytuł", categoryId: cat, level: "beginner", body: "x", publish: true };
    expect(articleSchema.safeParse({ ...base, slug: "Zły slug" }).success).toBe(false);
    expect(articleSchema.safeParse({ ...base, slug: "ok-slug" }).success).toBe(true);
    expect(articleSchema.safeParse({ ...base, title: "ab" }).error?.issues[0]?.message).toBe("article.titleLength");
    expect(articleSchema.safeParse({ ...base, body: "  " }).error?.issues[0]?.message).toBe("article.bodyRequired");
    expect(articleSchema.safeParse({ ...base, level: "expert" }).success).toBe(false);
    expect(articleSchema.safeParse({ ...base, title: "!!!" }).error?.issues[0]?.message).toBe("article.slug");
  });
  it("excerpt fallback", () => {
    expect(articleExcerpt(null, "krótki")).toBe("krótki");
    expect(articleExcerpt(" własna ", "x")).toBe("własna");
    expect(articleExcerpt(null, "słowo ".repeat(100), 20)).toBe("słowo słowo słowo…");
  });
  it("list params", () => {
    expect(parseKnowledgeParams({ category: "lipo", level: "advanced", q: " bateria ", page: "2" })).toEqual({
      category: "lipo",
      level: "advanced",
      q: "bateria",
      page: 2,
    });
    expect(parseKnowledgeParams({ category: "<x>", level: "pro", q: "a", page: "-1" })).toEqual({ page: 1 });
  });
});

describe("spots", () => {
  it("public position matches the database grid", () => {
    expect(publicPosition(52.229676, 21.012229, true)).toEqual({ lat: 52.22, lng: 21 });
    expect(publicPosition(50.061947, 19.936856, true)).toEqual({ lat: 50.06, lng: 19.95 });
    expect(publicPosition(52.229676, 21.012229, false)).toEqual({ lat: 52.22968, lng: 21.01223 });
  });
  it("parses pasted coordinates", () => {
    expect(parseLatLng("52.2297, 21.0122")).toEqual({ lat: 52.2297, lng: 21.0122 });
    expect(parseLatLng("52,2297 21,0122")).toEqual({ lat: 52.2297, lng: 21.0122 });
    expect(parseLatLng("95, 10")).toBeNull();
    expect(parseLatLng("abc")).toBeNull();
  });
  it("validates a spot", () => {
    const ok = spotSchema.parse({ name: " Łąka ", terrain: "field", access: "unknown", hideExact: true, lat: "52,1", lng: 21 });
    expect(ok).toMatchObject({ name: "Łąka", lat: 52.1, lng: 21, description: null, obstacles: null });
    const bad = spotSchema.safeParse({ name: "ab", terrain: "moon", access: "x", hideExact: true, lat: "", lng: 200 });
    expect(bad.error?.issues.map((i) => i.message).sort()).toEqual(["spot.access", "spot.lng", "spot.location", "spot.nameLength", "spot.terrain"]);
  });
  it("filters", () => {
    expect(parseSpotParams({ terrain: "forest", access: "public", rating: "4" })).toEqual({ terrain: "forest", access: "public", minRating: 4 });
    expect(parseSpotParams({ terrain: "x", rating: "9" })).toEqual({ terrain: undefined, access: undefined, minRating: undefined });
  });
});
