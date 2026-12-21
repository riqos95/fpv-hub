import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import pl from "../../messages/pl.json";
import { SECTION_NAMESPACES, sharedMessages } from "./client-messages";

/** Komponenty klienckie spoza swojego działu, opakowane w <SectionMessages> przez stronę. */
const WRAPPED: Record<string, string> = { "modules/catalog/submit-form.tsx": "admin" };

const src = join(__dirname, "..");
const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));

describe("client messages", () => {
  it("leave section texts out of the shared set", () => {
    const shared = sharedMessages(pl as never);
    for (const ns of SECTION_NAMESPACES) expect(shared).not.toHaveProperty(ns);
    expect(shared).toHaveProperty("nav");
  });
  it("are used in the browser only inside their own section", () => {
    const bad: string[] = [];
    for (const f of files) {
      const text = readFileSync(join(src, f), "utf8");
      if (!text.startsWith('"use client"')) continue;
      const name = relative(".", f);
      for (const ns of SECTION_NAMESPACES) {
        const used = new RegExp(`useTranslations\\("${ns}[".]|\\bt\\w*\\(["\`]${ns}\\.`).test(text);
        if (used && !name.startsWith(`modules/${ns}/`) && WRAPPED[name] !== ns) bad.push(`${name}: ${ns}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
