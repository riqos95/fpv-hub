import { describe, expect, it } from "vitest";
import { normalizeCity, parseCrewRadius } from "./crew";

describe("crew", () => {
  it("normalizes Polish city names", () => {
    expect(normalizeCity(" Łódź ")).toBe("lodz");
    expect(normalizeCity("Bielsko-Biała")).toBe("bielsko biala");
    expect(normalizeCity("%_")).toBe("");
  });
  it("parses the radius", () => {
    expect([parseCrewRadius("25"), parseCrewRadius("all"), parseCrewRadius(undefined), parseCrewRadius("9999")]).toEqual([25, null, 50, 50]);
  });
});
