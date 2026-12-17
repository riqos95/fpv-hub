import { describe, expect, it } from "vitest";
import { flattenKeys, resolveEnabledLocales } from "./index";

describe("resolveEnabledLocales", () => {
  it("defaults to Polish only", () => {
    expect(resolveEnabledLocales(undefined)).toEqual(["pl"]);
    expect(resolveEnabledLocales("")).toEqual(["pl"]);
  });
  it("enables English via flag and ignores unknown codes", () => {
    expect(resolveEnabledLocales("pl,en")).toEqual(["pl", "en"]);
    expect(resolveEnabledLocales("en, de")).toEqual(["pl", "en"]);
  });
});

describe("flattenKeys", () => {
  it("flattens nested messages", () => {
    expect(flattenKeys({ a: { b: "x", c: { d: "y" } }, e: "z" })).toEqual(["a.b", "a.c.d", "e"]);
  });
});

describe("flattenKeys with arrays", () => {
  it("indexes list items so locales must have equally long lists", () => {
    expect(flattenKeys({ a: ["x", "y"] })).toEqual(["a.0", "a.1"]);
  });
});
