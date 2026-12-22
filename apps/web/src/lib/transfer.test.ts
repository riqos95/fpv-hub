import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string, ext: RegExp) =>
  readdirSync(path.join(process.cwd(), dir), { recursive: true, encoding: "utf8" })
    .filter((f) => ext.test(f))
    .map((f) => ({ f, text: readFileSync(path.join(process.cwd(), dir, f), "utf8") }));

/** Transfer Supabase jest limitowany (5 GB miesięcznie): te zasady pilnują, żeby nie wyczerpał się sam. */
describe("Supabase transfer", () => {
  it("videos download only after pressing play", () => {
    const players = files("src", /\.tsx$/).flatMap(({ f, text }) => (text.match(/<video\b[\s\S]*?\/>/g) ?? []).map((tag) => ({ f, tag })));
    expect(players.length).toBeGreaterThan(0);
    // Podgląd z pliku na urządzeniu (blob:) nic nie pobiera; tu sprawdzamy odtwarzacze z adresem ze Storage.
    for (const { f, tag } of players) if (/Url\(/.test(tag)) expect(tag, f).toContain('preload="none"');
  });
  it("every e2e test uses the transfer-saving fixtures", () => {
    for (const { f, text } of files("e2e", /\.spec\.ts$/)) expect(text, f).not.toContain('from "@playwright/test"');
  });
});
