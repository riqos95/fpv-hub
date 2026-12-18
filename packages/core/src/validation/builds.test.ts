import { describe, expect, it } from "vitest";
import { fieldErrors } from "./auth";
import {
  BUILD_SLOTS,
  SLOT_CATEGORY,
  buildSchema,
  estimateBuildCost,
  formatSpecValue,
  parseBuildFilters,
  parseComponentFilters,
  parseIdList,
  parseSpecFields,
  reviewSchema,
  valuesDiffer,
} from "./builds";

const base = {
  name: "  Mój 5 cali ",
  category: "5inch",
  purpose: "freestyle",
  videoSystem: "analog",
  controlSystem: "elrs",
  weightG: "650",
  description: "",
  publish: true,
  parts: [{ slot: "motors", componentId: "2b5a4f8e-1c1d-4b4e-9a0a-000000000001", quantity: 4, pricePln: "" }],
};

describe("buildSchema", () => {
  it("normalizes input", () => {
    const r = buildSchema.parse(base);
    expect(r.name).toBe("Mój 5 cali");
    expect(r.weightG).toBe(650);
    expect(r.description).toBeNull();
    expect(r.parts[0]).toMatchObject({ slot: "motors", quantity: 4, pricePln: null, customName: null });
  });
  it("accepts decimal comma prices", () => {
    const r = buildSchema.parse({ ...base, parts: [{ slot: "frame", customName: "Rama", manufacturer: "X", quantity: 1, pricePln: "149,90" }] });
    expect(r.parts[0]?.pricePln).toBe(149.9);
  });
  it("requires a manufacturer for parts outside the catalog", () => {
    const r = buildSchema.safeParse({ ...base, parts: [{ slot: "frame", customName: "Tern-LR40", manufacturer: "  ", quantity: 1 }] });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error)["parts.0.manufacturer"]).toBe("build.manufacturerRequired");
    const ok = buildSchema.parse({ ...base, parts: [{ slot: "frame", customName: " Tern-LR40 ", manufacturer: " GEPRC ", quantity: 1 }] });
    expect(ok.parts[0]).toMatchObject({ customName: "Tern-LR40", manufacturer: "GEPRC", componentId: null });
  });
  it("drops the typed name when a catalog part is chosen", () => {
    const r = buildSchema.parse({ ...base, parts: [{ ...base.parts[0], customName: "x", manufacturer: "y" }] });
    expect(r.parts[0]).toMatchObject({ customName: null, manufacturer: null });
  });
  it("requires name, valid enums and a named part", () => {
    const r = buildSchema.safeParse({ ...base, name: " ", category: "12inch", parts: [{ slot: "vtx", quantity: 1 }] });
    expect(r.success).toBe(false);
    if (!r.success) {
      const e = fieldErrors(r.error);
      expect(e.name).toBe("build.nameRequired");
      expect(e.category).toBe("build.category");
      expect(e["parts.0.customName"]).toBe("build.partRequired");
    }
  });
  it("rejects bad numbers", () => {
    const r = buildSchema.safeParse({ ...base, weightG: "12.5", parts: [{ slot: "frame", customName: "x", manufacturer: "y", quantity: 99 }] });
    expect(r.success).toBe(false);
    if (!r.success) {
      const e = fieldErrors(r.error);
      expect(e.weightG).toBe("build.weight");
      expect(e["parts.0.quantity"]).toBe("build.quantity");
    }
  });
});

describe("slots", () => {
  it("maps every slot", () => {
    for (const s of BUILD_SLOTS) expect(s in SLOT_CATEGORY).toBe(true);
  });
});

describe("estimateBuildCost", () => {
  it("sums part or catalog price times quantity and counts missing prices", () => {
    expect(
      estimateBuildCost([
        { quantity: 4, catalogPricePln: 100 },
        { quantity: 1, pricePln: 50, catalogPricePln: 999 },
        { quantity: 1 },
      ]),
    ).toEqual({ total: 450, priced: 2, unpriced: 1 });
  });
  it("returns null when nothing is priced", () => {
    expect(estimateBuildCost([{ quantity: 1 }]).total).toBeNull();
  });
});

describe("spec fields", () => {
  const fields = parseSpecFields([
    { key: "kv", type: "number", unit: "KV", label: { pl: "KV", en: "KV" } },
    { key: "size_in", type: "number", unit: '"', label: { pl: "Rozmiar", en: "Size" } },
    { key: "aio", type: "boolean", label: { pl: "AIO", en: "AIO" } },
    { key: "BAD KEY", type: "number", label: { pl: "x", en: "x" } },
  ]);
  const labels = { yes: "Tak", no: "Nie" };
  it("skips invalid definitions", () => {
    expect(fields.map((f) => f.key)).toEqual(["kv", "size_in", "aio"]);
    expect(parseSpecFields("nope")).toEqual([]);
  });
  it("formats values by type and locale", () => {
    expect(formatSpecValue(fields[0]!, 1950, "pl", labels)).toBe("1950 KV");
    expect(formatSpecValue(fields[1]!, 5.1, "pl", labels)).toBe('5,1"');
    expect(formatSpecValue(fields[2]!, true, "pl", labels)).toBe("Tak");
    expect(formatSpecValue(fields[0]!, "1950", "pl", labels)).toBeNull();
    expect(formatSpecValue(fields[0]!, null, "pl", labels)).toBeNull();
  });
});

describe("filters", () => {
  it("parses build filters and ignores junk", () => {
    expect(parseBuildFilters({ category: "5inch", video: "nope", min: "100", max: "x", sort: "top", page: "2" })).toEqual({
      category: "5inch",
      videoSystem: undefined,
      purpose: undefined,
      priceMin: 100,
      priceMax: undefined,
      sort: "top",
      page: 2,
    });
    expect(parseBuildFilters({ page: "-1" }).page).toBe(1);
  });
  it("parses component filters", () => {
    const f = parseComponentFilters({ q: " a ", category: "Motors!", verified: "1" });
    expect(f.q).toBeUndefined();
    expect(f.category).toBeUndefined();
    expect(f.verifiedOnly).toBe(true);
    expect(parseComponentFilters({ q: "2207", category: "motors" })).toMatchObject({ q: "2207", category: "motors", sort: "new" });
  });
  it("parses id lists", () => {
    const a = "2b5a4f8e-1c1d-4b4e-9a0a-000000000001";
    const b = "2b5a4f8e-1c1d-4b4e-9a0a-000000000002";
    expect(parseIdList(`${a},${a},x,${b.toUpperCase()}`, 3)).toEqual([a, b]);
    expect(parseIdList(undefined, 3)).toEqual([]);
  });
  it("detects differing values", () => {
    expect(valuesDiffer([1, 1, 1])).toBe(false);
    expect(valuesDiffer(["a", null, "a"])).toBe(true);
    expect(valuesDiffer([null, undefined, ""])).toBe(false);
  });
});

describe("reviewSchema", () => {
  it("validates rating", () => {
    expect(reviewSchema.safeParse({ componentId: "2b5a4f8e-1c1d-4b4e-9a0a-000000000001", rating: 0 }).success).toBe(false);
    expect(reviewSchema.parse({ componentId: "2b5a4f8e-1c1d-4b4e-9a0a-000000000001", rating: 5, body: " " }).body).toBeNull();
  });
});
