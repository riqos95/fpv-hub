import { expect, test } from "@playwright/test";

test.describe("PWA", () => {
  test("manifest is valid and installable", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBe(true);
    const m = await res.json();
    expect(m.name).toBe("FPV HUB");
    expect(m.start_url).toBe("/pl");
    expect(m.display).toBe("standalone");
    expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
    expect(m.shortcuts.map((s: { url: string }) => s.url)).toEqual(["/pl/community", "/pl/builds", "/pl/techlab", "/pl/spots"]);
    for (const icon of m.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  });

  test("service worker is served fresh with security headers", async ({ request }) => {
    const res = await request.get("/sw.js");
    expect(res.ok()).toBe(true);
    expect(res.headers()["cache-control"]).toContain("no-cache");
    expect(res.headers()["content-type"]).toContain("javascript");
    expect(res.headers()["content-security-policy"]).toContain("worker-src 'self'");
    const offline = await request.get("/offline.html");
    expect(offline.ok()).toBe(true);
  });

  test("registers the service worker and shows the offline page without network", async ({ page, context }) => {
    await page.goto("/pl");
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(scope).toMatch(/\/$/);
    // Czekamy, aż SW przejmie kontrolę nad stroną (clients.claim).
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    // Zasoby statyczne trafiają do cache, HTML — nie (może zawierać dane zalogowanego użytkownika).
    const cached = await page.evaluate(async () => {
      const names = await caches.keys();
      const urls: string[] = [];
      for (const n of names) for (const r of await (await caches.open(n)).keys()) urls.push(new URL(r.url).pathname);
      return { names, urls };
    });
    expect(cached.names.every((n) => n.startsWith("fpv-"))).toBe(true);
    expect(cached.urls).toContain("/offline.html");
    expect(cached.urls.some((u) => u.startsWith("/pl"))).toBe(false);

    await context.setOffline(true);
    await page.goto("/pl/builds").catch(() => undefined);
    await expect(page.getByTestId("offline-page")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Brak połączenia z internetem" })).toBeVisible();
    // Ikona na stronie offline pochodzi z cache (bez sieci).
    await expect
      .poll(() => page.getByTestId("offline-page").locator("img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
      .toBeGreaterThan(0);

    await expect(page.getByRole("button", { name: "Spróbuj ponownie" })).toBeVisible();
    // Po powrocie sieci strona offline sama się przeładowuje (zdarzenie "online").
    await context.setOffline(false);
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Brak połączenia z internetem");
    await expect(page).toHaveURL(/\/pl\/builds$/);
  });
});
