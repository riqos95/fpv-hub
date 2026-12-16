import { expect, test, type Page } from "@playwright/test";
import { Secret, TOTP } from "otpauth";

/**
 * Pełny przepływ konta na prawdziwym projekcie Supabase (testowym!).
 * Wymaga: NEXT_PUBLIC_SUPABASE_URL / ANON_KEY oraz wyłączonego potwierdzania e-mail w projekcie testowym.
 */
test.describe.configure({ mode: "serial" });
test.describe("account flow (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, "Supabase not configured");
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop", "runs once, on desktop");
  });

  const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
  const username = `e2e_${id}`.slice(0, 24);
  const email = `e2e-${id}@example.com`;
  const password = `Pilot${id}9x`;
  let totpSecret = "";

  const code = () => new TOTP({ secret: Secret.fromBase32(totpSecret), digits: 6, period: 30 }).generate();

  async function login(page: Page) {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Hasło", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
  }

  test("register → lands on profile settings", async ({ page }) => {
    await page.goto("/pl/auth/register");
    await page.getByLabel("Nazwa użytkownika").fill(username);
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Hasło", { exact: true }).fill(password);
    await page.getByLabel("Powtórz hasło").fill(password);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Załóż konto" }).click();
    await expect(page).toHaveURL(/\/pl\/settings\/profile$/);
    await expect(page.getByLabel("Nazwa użytkownika")).toHaveValue(username);
  });

  test("validation errors are shown next to fields", async ({ page }) => {
    await page.goto("/pl/auth/register");
    await page.getByLabel("Nazwa użytkownika").fill("x");
    await page.getByRole("button", { name: "Załóż konto" }).click();
    await expect(page.getByText("Użyj 3–24 znaków")).toBeVisible();
    await expect(page.getByText("Zaakceptuj zasady")).toBeVisible();
  });

  test("edit profile and see it on the public page (XSS-safe)", async ({ page }) => {
    await login(page);
    await page.goto("/pl/settings/profile");
    await page.getByLabel("Wyświetlana nazwa").fill("Testowy Pilot");
    await page.getByLabel("O mnie").fill('<img src=x onerror="window.__xss=1"> Lubię freestyle');
    await page.getByLabel("Doświadczenie").selectOption("advanced");
    await page.getByRole("button", { name: "Zapisz zmiany" }).click();
    await expect(page.getByText("Zapisano zmiany w profilu.")).toBeVisible();

    await page.goto(`/pl/u/${username}`);
    await expect(page.getByRole("heading", { level: 1, name: "Testowy Pilot" })).toBeVisible();
    await expect(page.getByText("Lubię freestyle")).toBeVisible();
    await expect(page.getByText("Zaawansowany")).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });

  test("enable MFA (TOTP) and get aal2 session", async ({ page }) => {
    await login(page);
    await page.goto("/pl/settings/security");
    await page.getByRole("button", { name: "Włącz MFA" }).click();
    totpSecret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
    expect(totpSecret).toMatch(/^[A-Z2-7]+=*$/);
    await page.getByLabel("Kod z aplikacji").fill(code());
    await page.getByRole("button", { name: "Potwierdź i włącz" }).click();
    await expect(page.getByText("MFA zostało włączone.")).toBeVisible();
  });

  test("login now requires the TOTP code", async ({ page }) => {
    await login(page);
    await expect(page).toHaveURL(/\/pl\/auth\/mfa/);
    await page.getByLabel("Kod z aplikacji uwierzytelniającej").fill("000000");
    await page.getByRole("button", { name: "Potwierdź" }).click();
    await expect(page.getByText("Nieprawidłowy lub wygasły kod.")).toBeVisible();
    await page.getByLabel("Kod z aplikacji uwierzytelniającej").fill(code());
    await page.getByRole("button", { name: "Potwierdź" }).click();
    await page.goto("/pl/settings/security");
    await expect(page.getByText("hasło + MFA")).toBeVisible();
    await expect(page.getByTestId("role-badge")).toHaveText("Użytkownik");
  });

  test("logout clears the session", async ({ page }) => {
    await login(page);
    await page.getByLabel("Kod z aplikacji uwierzytelniającej").fill(code());
    await page.getByRole("button", { name: "Potwierdź" }).click();
    await page.goto("/pl");
    await page.getByRole("button", { name: "Wyloguj" }).click();
    await page.goto("/pl/settings/profile");
    await expect(page).toHaveURL(/\/pl\/auth\/login/);
  });
});
