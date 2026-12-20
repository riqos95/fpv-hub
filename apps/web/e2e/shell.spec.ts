import { expect, test } from "@playwright/test";

test.describe("i18n routing", () => {
  test("redirects / to the Polish dashboard", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/pl$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "pl");
    await expect(page.getByRole("heading", { level: 1, name: "Witaj w FPV HUB" })).toBeVisible();
  });

  test("English is disabled by flag (404) and shown as inactive in switcher", async ({ page, request }) => {
    const res = await request.get("/en");
    expect(res.status()).toBe(404);
    await page.goto("/pl");
    const switcher = page.getByRole("group", { name: "Język" }).filter({ visible: true }).first();
    await expect(switcher.locator('[aria-disabled="true"]')).toHaveText("en");
  });

  test("unknown path shows localized 404", async ({ page }) => {
    const res = await page.goto("/pl/nie-ma-takiej-strony");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Nie znaleziono strony" })).toBeVisible();
  });
});

test.describe("dashboard", () => {
  test("renders all sections and calculator shortcuts", async ({ page }) => {
    await page.goto("/pl");
    for (const s of ["latestPosts", "popularBuilds", "newComponents", "featuredGuides", "calculators", "news"]) {
      await expect(page.getByTestId(`section-${s}`)).toBeVisible();
    }
    // Aktywność społeczności jest na razie ukryta (SHOW_COMMUNITY_ACTIVITY).
    await expect(page.getByTestId("section-activity")).toHaveCount(0);
    await expect(page.getByTestId("section-calculators").getByRole("link")).toHaveCount(7);
  });

  test("has no horizontal overflow", async ({ page }) => {
    await page.goto("/pl");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("sends security headers", async ({ request }) => {
    const res = await request.get("/pl");
    const h = res.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-powered-by"]).toBeUndefined();
  });
});

test.describe("navigation", () => {
  test("desktop/tablet: sidebar visible, bottom nav hidden", async ({ page }, info) => {
    test.skip(info.project.name === "mobile");
    await page.goto("/pl");
    await expect(page.locator("aside")).toBeVisible();
    await expect(page.locator("nav.fixed.bottom-0")).toBeHidden();
    await page.locator("aside").getByRole("link", { name: "Buildy" }).click();
    await expect(page).toHaveURL(/\/pl\/builds$/);
    await expect(page.getByRole("heading", { level: 1, name: "Buildy" })).toBeVisible();
    await expect(page.locator("aside").getByRole("link", { name: "Buildy" })).toHaveAttribute("aria-current", "page");
  });

  test("desktop: uses multi-column layout", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop");
    await page.goto("/pl");
    const posts = await page.getByTestId("section-latestPosts").boundingBox();
    const calc = await page.getByTestId("section-calculators").boundingBox();
    expect(posts && calc && calc.x > posts.x + posts.width - 1).toBeTruthy();
  });

  test("mobile: bottom nav and 'More' drawer", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile");
    await page.goto("/pl");
    await expect(page.locator("aside")).toBeHidden();
    const bottom = page.getByRole("navigation", { name: "Nawigacja główna" });
    await expect(bottom).toBeVisible();
    await bottom.getByRole("button", { name: "Więcej" }).click();
    const drawer = page.getByRole("dialog", { name: "Wszystkie moduły" });
    await expect(drawer).toBeVisible();
    await drawer.getByRole("link", { name: "Miejscówki" }).click();
    await expect(page).toHaveURL(/\/pl\/spots$/);
    await expect(drawer).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: "Miejscówki" })).toBeVisible();
  });
});

test.describe("PWA", () => {
  test("serves a valid web manifest with icons", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.ok()).toBeTruthy();
    const m = await res.json();
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/pl");
    for (const icon of m.icons) {
      const r = await request.get(icon.src);
      expect(r.ok(), icon.src).toBeTruthy();
    }
  });

  test("links manifest and apple touch icon", async ({ page }) => {
    await page.goto("/pl");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"], meta[name="mobile-web-app-capable"]').first()).toHaveCount(1);
  });
});

test.describe("installed app on iPhone (safe area)", () => {
  test("header buttons sit below the status bar and stay clickable", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile", "phone layout only");
    await page.goto("/pl");
    // Chromium nie ma paska statusu: symulujemy wcięcie jak na iPhonie (env(safe-area-inset-top) ≈ 59 px).
    await page.addStyleTag({ content: '[data-testid="mobile-header"] { padding-top: 59px !important; }' });
    const header = page.getByTestId("mobile-header");
    const row = page.getByTestId("mobile-header-row");
    const headerBox = (await header.boundingBox())!;
    const rowBox = (await row.boundingBox())!;
    expect(Math.round(rowBox.height)).toBe(56);
    expect(rowBox.y).toBeGreaterThanOrEqual(59);
    expect(Math.round(headerBox.height)).toBeGreaterThanOrEqual(59 + 56);
    // Przyciski w rzędzie są w całości poniżej paska statusu i reagują na kliknięcie.
    const login = row.getByRole("link", { name: "Zaloguj" });
    const loginBox = (await login.boundingBox())!;
    expect(loginBox.y).toBeGreaterThanOrEqual(59);
    await login.click();
    await expect(page).toHaveURL(/\/pl\/auth\/login/);
  });
});
