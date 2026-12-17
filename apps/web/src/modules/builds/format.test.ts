import { describe, expect, it } from "vitest";
import { formatPln, formatRating, toNumber } from "./format";

const clean = (s: string | null) => s?.replace(/\s/g, " ");

describe("formatPln", () => {
  it("formats złoty amounts", () => {
    expect(clean(formatPln(1505, "pl"))).toBe("1505 zł");
    expect(clean(formatPln("149.9", "pl"))).toBe("149,90 zł");
    expect(formatPln(null, "pl")).toBeNull();
    expect(formatPln("abc", "pl")).toBeNull();
  });
});

describe("formatRating", () => {
  it("formats with one decimal", () => {
    expect(formatRating("4.50", "pl")).toBe("4,5");
    expect(formatRating(null, "pl")).toBeNull();
  });
});

describe("toNumber", () => {
  it("parses numeric strings", () => {
    expect(toNumber("12.5")).toBe(12.5);
    expect(toNumber("")).toBeNull();
  });
});
