import { describe, expect, it } from "vitest";
import {
  adminPage,
  adminQuery,
  articleCategorySchema,
  banExpiry,
  banSchema,
  buildSpecs,
  componentCategorySchema,
  componentFormSchema,
  modReasonSchema,
  newsSchema,
} from "./admin";

const UUID = "3f1c2b4a-1111-4222-8333-444455556666";

describe("modReasonSchema", () => {
  it("trims and requires 3-500 chars", () => {
    expect(modReasonSchema.parse("  spam  ")).toBe("spam");
    expect(modReasonSchema.safeParse("ab").success).toBe(false);
    expect(modReasonSchema.safeParse("x".repeat(501)).success).toBe(false);
  });
});

describe("ban", () => {
  it("validates duration and reason", () => {
    expect(banSchema.safeParse({ userId: UUID, reason: "Spam w komentarzach", duration: "7" }).success).toBe(true);
    expect(banSchema.safeParse({ userId: UUID, reason: "Spam", duration: "3" }).success).toBe(false);
    expect(banSchema.safeParse({ userId: "nope", reason: "Spam", duration: "7" }).success).toBe(false);
  });
  it("computes expiry", () => {
    const now = new Date("2026-12-20T10:00:00Z");
    expect(banExpiry("permanent", now)).toBeNull();
    expect(banExpiry("7", now)).toBe("2026-12-27T10:00:00.000Z");
  });
});

describe("newsSchema", () => {
  it("accepts https links only", () => {
    const base = { title: "Nowa wersja", body: "Treść", published: true };
    expect(newsSchema.parse({ ...base, linkUrl: "" }).linkUrl).toBeNull();
    expect(newsSchema.parse({ ...base, linkUrl: " https://example.com/a " }).linkUrl).toBe("https://example.com/a");
    expect(newsSchema.safeParse({ ...base, linkUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(newsSchema.safeParse({ ...base, linkUrl: "http://example.com" }).success).toBe(false);
    expect(newsSchema.safeParse({ ...base, title: "ab" }).success).toBe(false);
  });
});

describe("categories", () => {
  it("validates article category", () => {
    expect(articleCategorySchema.safeParse({ slug: "drony-kina", namePl: "Kino", nameEn: "Cine", position: "3", isActive: true }).success).toBe(true);
    expect(articleCategorySchema.safeParse({ slug: "Złe Slug", namePl: "x", nameEn: "x", position: 0, isActive: true }).success).toBe(false);
  });
  it("parses spec fields JSON", () => {
    const ok = componentCategorySchema.parse({
      slug: "gogle",
      namePl: "Gogle",
      nameEn: "Goggles",
      position: 1,
      isActive: true,
      icon: "",
      specFields: '[{"key":"fov","type":"number","unit":"°","label":{"pl":"Pole widzenia","en":"FOV"}}]',
    });
    expect(ok.specFields).toHaveLength(1);
    expect(ok.icon).toBeNull();
    const bad = (specFields: string) =>
      componentCategorySchema.safeParse({ slug: "gogle", namePl: "G", nameEn: "G", position: 1, isActive: true, specFields });
    expect(bad("{nope").error?.issues[0]?.message).toBe("admin.category.specJson");
    expect(bad('[{"key":"A B","type":"number","label":{"pl":"a","en":"a"}}]').error?.issues[0]?.message).toBe("admin.category.specInvalid");
    expect(
      bad('[{"key":"a","type":"text","label":{"pl":"a","en":"a"}},{"key":"a","type":"text","label":{"pl":"b","en":"b"}}]').error?.issues[0]
        ?.message,
    ).toBe("admin.category.specDuplicate");
  });
});

describe("components", () => {
  it("parses the form", () => {
    const r = componentFormSchema.parse({
      categoryId: UUID,
      name: " Silnik X ",
      manufacturer: "Przykład",
      pricePln: "129,99",
      description: "",
      isDemo: true,
      verified: false,
    });
    expect(r).toMatchObject({ name: "Silnik X", pricePln: 129.99, description: null, specs: {} });
    expect(componentFormSchema.safeParse({ categoryId: UUID, name: "", manufacturer: "a", isDemo: false, verified: false }).success).toBe(false);
    expect(componentFormSchema.safeParse({ categoryId: UUID, name: "a", manufacturer: "a", pricePln: "-1", isDemo: false, verified: false }).success).toBe(false);
  });
  it("builds typed specs from form values", () => {
    const fields = [
      { key: "kv", type: "number" as const, label: { pl: "KV", en: "KV" } },
      { key: "mount", type: "text" as const, label: { pl: "Mocowanie", en: "Mount" } },
      { key: "bt", type: "boolean" as const, label: { pl: "BT", en: "BT" } },
    ];
    expect(buildSpecs(fields, { kv: "1950", mount: " 16x16 ", bt: "true", extra: "x" })).toEqual({
      ok: true,
      specs: { kv: 1950, mount: "16x16", bt: true },
    });
    expect(buildSpecs(fields, { kv: "abc" })).toEqual({ ok: false, field: "kv" });
    expect(buildSpecs(fields, { kv: "", bt: "" })).toEqual({ ok: true, specs: {} });
  });
});

describe("params", () => {
  it("sanitizes page and query", () => {
    expect(adminPage("3")).toBe(3);
    expect(adminPage("-1")).toBe(1);
    expect(adminPage(undefined)).toBe(1);
    expect(adminQuery(["  abc  "])).toBe("abc");
    expect(adminQuery("x".repeat(100)).length).toBe(60);
  });
});
