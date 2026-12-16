import { expect, test } from "@playwright/test";

// Zachowanie bez skonfigurowanego Supabase (np. build CI lub Vercel przed konfiguracją).
test.describe("auth without Supabase configured", () => {
  test.skip(!!process.env.NEXT_PUBLIC_SUPABASE_URL, "Supabase is configured");

  test("login page explains that login is unavailable (no fake form)", async ({ page }) => {
    await page.goto("/pl/auth/login");
    await expect(page.getByRole("heading", { level: 1, name: "Logowanie" })).toBeVisible();
    await expect(page.getByText("Logowanie nie jest jeszcze dostępne")).toBeVisible();
    await expect(page.locator("form input[type=password]")).toHaveCount(0);
  });

  test("protected settings redirect to login", async ({ page }) => {
    await page.goto("/pl/settings/profile");
    await expect(page).toHaveURL(/\/pl\/auth\/login/);
  });

  test("navigation shows login and sign-up entry points", async ({ page }, info) => {
    test.skip(info.project.name === "mobile");
    await page.goto("/pl");
    const menu = page.getByTestId("anon-menu");
    await expect(menu.getByRole("link", { name: "Zaloguj się" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Załóż konto" })).toBeVisible();
  });
});
