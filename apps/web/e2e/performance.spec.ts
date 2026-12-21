import { expect, test } from "@playwright/test";

/** Szybkość na telefonie: mało kodu na start i natychmiastowa reakcja na dotknięcie. */
test.describe("performance", () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== "mobile", "phone only"));

  test("home page ships little JavaScript and no Supabase client to guests", async ({ page, request }) => {
    const scripts = new Set<string>();
    page.on("request", (r) => r.resourceType() === "script" && scripts.add(r.url()));
    await page.goto("/pl", { waitUntil: "networkidle" });
    await expect(page.getByTestId("mobile-header").getByRole("link", { name: "Zaloguj" })).toBeVisible();
    const bodies = await Promise.all([...scripts].map(async (u) => (await request.get(u)).text()));
    expect(bodies.some((b) => b.includes("GoTrueClient"))).toBe(false);
    // Rozmiar po rozpakowaniu; budżet ok. 10% ponad stan z 2026-12-21 (713 kB).
    expect(bodies.reduce((n, b) => n + b.length, 0) / 1024).toBeLessThan(800);
  });

  test("tapping a link shows progress at once, before the server answers", async ({ page }) => {
    await page.goto("/pl");
    // Serwer „myśli”: odpowiedzi na przejścia czekają, aż je zwolnimy.
    let release = () => {};
    const gate = new Promise<void>((r) => (release = r));
    await page.route(/_rsc=/, async (route) => {
      await gate;
      await route.continue().catch(() => undefined);
    });
    await page.getByRole("contentinfo").or(page.locator("nav")).getByRole("link", { name: "Społeczność" }).last().click();
    await expect(page.getByTestId("nav-progress")).toBeAttached({ timeout: 1000 });
    release();
    await expect(page).toHaveURL(/\/pl\/community$/);
    await expect(page.getByTestId("nav-progress")).toHaveCount(0);
  });
});
