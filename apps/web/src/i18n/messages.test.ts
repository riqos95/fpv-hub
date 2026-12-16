import { describe, expect, it } from "vitest";
import { ALL_LOCALES, flattenKeys } from "@fpv/i18n";
import { TECHLAB_CALCULATORS } from "@fpv/core";
import pl from "../../messages/pl.json";
import en from "../../messages/en.json";

const all = { pl, en } as const;

describe("translation files", () => {
  it("exist for every supported locale", () => {
    for (const l of ALL_LOCALES) expect(all[l]).toBeDefined();
  });
  it("have identical keys in every locale", () => {
    const reference = flattenKeys(pl).sort();
    for (const l of ALL_LOCALES) expect(flattenKeys(all[l]).sort()).toEqual(reference);
  });
  it("have no empty strings", () => {
    for (const l of ALL_LOCALES) {
      const walk = (o: unknown): void => {
        if (typeof o === "string") expect(o.trim()).not.toBe("");
        else Object.values(o as object).forEach(walk);
      };
      walk(all[l]);
    }
  });
  it("label every Tech Lab calculator", () => {
    for (const c of TECHLAB_CALCULATORS) expect(pl.techlab.calculators[c]).toBeTruthy();
  });
});
