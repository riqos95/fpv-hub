import { expect, test } from "@playwright/test";

test.describe("pilot cheat sheet", () => {
  test("shows limits, subcategories, zones and official sources", async ({ page }) => {
    await page.goto("/pl/cheatsheet");
    await expect(page.getByRole("heading", { level: 1, name: "Ściąga pilota" })).toBeVisible();
    await expect(page.getByTestId("cheatsheet-as-of")).toContainText("Stan na grudzień 2026");
    await expect(page.getByTestId("regulations-warning")).toContainText("obowiązuje aktualne prawo");

    const limits = page.getByTestId("cheatsheet-limits");
    for (const value of ["120 m", "< 25 kg", "30 m / 5 m", "150 m", "14 lat", "VLOS"]) await expect(limits).toContainText(value);

    for (const sub of ["a1", "a2", "a3"]) await expect(page.getByTestId(`cheatsheet-${sub}`)).toBeVisible();
    await expect(page.getByTestId("cheatsheet-a3")).toContainText("150 m");

    const zones = page.getByTestId("cheatsheet-zones");
    for (const code of ["DRA-P", "DRA-R", "CTR / ATZ", "DRA-T", "DRA-I"]) await expect(zones).toContainText(code);

    const sources = page.getByTestId("cheatsheet-sources").getByRole("link");
    await expect(sources).toHaveCount(4);
    for (const link of await sources.all()) {
      await expect(link).toHaveAttribute("href", /^https:\/\//);
      await expect(link).toHaveAttribute("rel", /noopener/);
    }

    // Spis treści przewija do sekcji.
    await page.getByTestId("cheatsheet-toc").getByRole("link", { name: "Strefy" }).click();
    await expect(page).toHaveURL(/#zones$/);
    await expect(page.getByRole("heading", { level: 2, name: /Strefy/ })).toBeInViewport();
  });

  test("is linked from the knowledge base", async ({ page }) => {
    test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, "knowledge base needs Supabase");
    await page.goto("/pl/knowledge");
    await page.getByTestId("cheatsheet-link").click();
    await expect(page).toHaveURL(/\/pl\/cheatsheet$/);

    await page.goto("/pl/knowledge/przepisy-od-czego-zaczac");
    await expect(page.getByTestId("cheatsheet-link")).toHaveAttribute("href", "/pl/cheatsheet");
  });

  test("is reachable from the main navigation", async ({ page }) => {
    await page.goto("/pl");
    const nav = page.getByRole("navigation", { name: "Nawigacja główna" }).filter({ visible: true }).first();
    const direct = nav.getByRole("link", { name: /Ściąga/ });
    if (await direct.count()) {
      await direct.click();
    } else {
      // Mobilnie: pozycja w menu „Więcej”.
      await nav.getByRole("button", { name: /Więcej/ }).click();
      await page.getByRole("dialog").getByRole("link", { name: /Ściąga/ }).click();
    }
    await expect(page).toHaveURL(/\/pl\/cheatsheet$/);
  });

  test("prints without the app navigation", async ({ page }) => {
    await page.goto("/pl/cheatsheet");
    await page.emulateMedia({ media: "print" });
    await expect(page.getByTestId("cheatsheet-print")).toBeHidden();
    await expect(page.getByTestId("cheatsheet-toc")).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Nawigacja główna" }).filter({ visible: true })).toHaveCount(0);
    const padding = await page.locator("#main").evaluate((el) => getComputedStyle(el.parentElement!).paddingLeft);
    expect(padding).toBe("0px");
  });
});
