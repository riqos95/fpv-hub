import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { type BrowserContext, test as base } from "@playwright/test";

export * from "@playwright/test";

/**
 * Oszczędzanie transferu Supabase (5 GB miesięcznie na planie Free).
 * Testy otwierają prawdziwe strony setki razy, więc:
 *   * filmy ze Storage są blokowane (wyjątek: test wysyłki filmu ustawia `allowVideo`),
 *   * każde zdjęcie pobieramy raz, potem idzie z dysku.
 * Wszystkie testy muszą importować `test` z tego pliku (pilnuje tego src/lib/transfer.test.ts).
 */
const CACHE = path.join(tmpdir(), "fpv-e2e-media");
const PUBLIC_FILES = /\/storage\/v1\/object\/public\//;
const VIDEO = /\.(mp4|webm|mov)($|[?#])/i;

async function saveTransfer(context: BrowserContext, allowVideo: boolean) {
  await context.route(PUBLIC_FILES, async (route) => {
    const request = route.request();
    if (request.method() !== "GET") return route.fallback();
    if (VIDEO.test(request.url())) return allowVideo ? route.fallback() : route.abort();
    const file = path.join(CACHE, createHash("sha256").update(request.url()).digest("hex"));
    try {
      if (!existsSync(file)) {
        const response = await route.fetch();
        if (response.status() !== 200) return await route.fulfill({ response });
        mkdirSync(CACHE, { recursive: true });
        const type = response.headers()["content-type"] ?? "application/octet-stream";
        writeFileSync(`${file}.type`, type);
        writeFileSync(`${file}.${process.pid}`, await response.body());
        renameSync(`${file}.${process.pid}`, file);
      }
      await route.fulfill({ body: readFileSync(file), contentType: readFileSync(`${file}.type`, "utf8"), headers: { "access-control-allow-origin": "*" } });
    } catch {
      // Strona zamknięta w trakcie pobierania.
      await route.abort().catch(() => undefined);
    }
  });
}

export const test = base.extend<object, { allowVideo: boolean }>({
  allowVideo: [false, { option: true, scope: "worker" }],
  // Obejmuje też konteksty tworzone w testach przez browser.newContext().
  browser: async ({ browser, allowVideo }, provide) => {
    const original = browser.newContext.bind(browser);
    browser.newContext = async (options) => {
      const context = await original(options);
      await saveTransfer(context, allowVideo);
      return context;
    };
    await provide(browser);
    browser.newContext = original;
  },
});
