import { describe, expect, it } from "vitest";
import { clamp, round } from "./number";

describe("round", () => {
  it("rounds to 2 decimals by default", () => {
    expect(round(1.005)).toBe(1.01);
    expect(round(3.14159)).toBe(3.14);
  });
  it("supports custom precision", () => {
    expect(round(3.14159, 0)).toBe(3);
    expect(round(3.14159, 4)).toBe(3.1416);
  });
  it("passes non-finite values through", () => {
    expect(round(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);
    expect(Number.isNaN(round(Number.NaN))).toBe(true);
  });
});

describe("clamp", () => {
  it("clamps into range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });
  it("throws on invalid range", () => {
    expect(() => clamp(1, 10, 0)).toThrow(RangeError);
  });
});
