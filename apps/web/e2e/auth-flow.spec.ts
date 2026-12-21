import { expect, test, type Page } from "@playwright/test";
import { Secret, TOTP } from "otpauth";
import sharp from "sharp";
import { createTestUser, deleteTestUsers, managementAvailable, type TestUser } from "../../../supabase/tests/helpers/management";

/**
 * Pełny przepływ konta na prawdziwym projekcie Supabase.
 * Konto testowe tworzy Management API (bez wysyłki e-maili) i usuwa je po testach.
 * Rejestracja przez formularz (wysyła e-mail) tylko gdy E2E_SIGNUP=1 na projekcie testowym z wyłączonym potwierdzaniem.
 */
test.describe.configure({ mode: "serial" });
test.describe("account flow (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "Supabase or Management API not configured");
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop", "runs once, on desktop");
  });

  let user: TestUser;
  let totpSecret = "";
  const code = () => new TOTP({ secret: Secret.fromBase32(totpSecret), digits: 6, period: 30 }).generate();

  test.beforeAll(async ({}, info) => {
    if (info.project.name === "desktop") user = await createTestUser("e2e");
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name === "desktop") await deleteTestUsers("e2e");
  });

  /** Wpisuje kod MFA; przy komunikacie o zmianie sieci (proxy z wieloma IP) ponawia jak użytkownik. */
  async function submitMfaCode(page: Page) {
    for (let i = 0; i < 4; i++) {
      await page.getByLabel("Kod z aplikacji uwierzytelniającej").fill(code());
      await page.getByRole("button", { name: "Potwierdź" }).click();
      const left = await page
        .waitForURL((u) => !u.pathname.includes("/auth/mfa"), { timeout: 8_000 })
        .then(() => true)
        .catch(() => false);
      if (left) return;
      await expect(page.getByText("Połączenie zmieniło sieć")).toBeVisible();
    }
    throw new Error("MFA code not accepted after retries");
  }

  async function login(page: Page, withCode = false) {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Hasło", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    if (withCode) {
      await expect(page).toHaveURL(/\/pl\/auth\/mfa/);
      await submitMfaCode(page);
    }
    await expect(page).not.toHaveURL(/\/auth\/login/);
  }

  test("registration form validates input next to fields", async ({ page }) => {
    await page.goto("/pl/auth/register");
    await page.getByLabel("Nazwa użytkownika").fill("x");
    await page.getByLabel("E-mail").fill("zly-adres");
    await page.getByRole("button", { name: "Załóż konto" }).click();
    await expect(page.getByText("Użyj 3–24 znaków")).toBeVisible();
    await expect(page.getByText("Podaj poprawny adres e-mail.")).toBeVisible();
    await expect(page.getByText("Zaakceptuj zasady")).toBeVisible();
  });

  test("taken username is rejected before sign-up", async ({ page }) => {
    await page.goto("/pl/auth/register");
    await page.getByLabel("Nazwa użytkownika").fill(user.username);
    await page.getByLabel("E-mail").fill("fpvtest-taken@example.com");
    await page.getByLabel("Hasło", { exact: true }).fill("Abcdefgh123");
    await page.getByLabel("Powtórz hasło").fill("Abcdefgh123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Załóż konto" }).click();
    await expect(page.getByText("Ta nazwa jest już zajęta.")).toBeVisible();
  });

  test("wrong password shows a generic error", async ({ page }) => {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Hasło", { exact: true }).fill("Nieprawidlowe123");
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page.getByText("Nieprawidłowy e-mail lub hasło.")).toBeVisible();
  });

  test("login, edit profile, see it on the public page (XSS-safe)", async ({ page }) => {
    await login(page);
    await page.goto("/pl/settings/profile");
    await page.getByLabel("Wyświetlana nazwa").fill("Testowy Pilot");
    await page.getByLabel("O mnie").fill('<img src=x onerror="window.__xss=1"> Lubię freestyle');
    await page.getByLabel("Doświadczenie").selectOption("advanced");
    await page.getByRole("button", { name: "Zapisz zmiany" }).click();
    await expect(page.getByText("Zapisano zmiany w profilu.")).toBeVisible();

    await page.goto(`/pl/u/${user.username}`);
    await expect(page.getByRole("heading", { level: 1, name: "Testowy Pilot" })).toBeVisible();
    await expect(page.getByText("Lubię freestyle")).toBeVisible();
    await expect(page.getByText("Zaawansowany")).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });

  test("avatar upload is compressed client-side and stored in own folder", async ({ page }) => {
    await login(page);
    await page.goto("/pl/settings/profile");
    const png = await sharp({ create: { width: 1600, height: 1000, channels: 3, background: "#2fa8f5" } }).png().toBuffer();
    await page.getByTestId("avatar-input").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: png });
    const img = page.locator("img[src*='/storage/v1/object/public/avatars/']").first();
    await expect(img).toBeVisible({ timeout: 15_000 });
    const src = (await img.getAttribute("src")) ?? "";
    expect(src).toContain(`/avatars/${user.id}/avatar-`);
    expect(src).toMatch(/\.webp$/);
    const res = await page.request.get(src);
    expect(res.headers()["content-type"]).toBe("image/webp");
    expect((await res.body()).length).toBeLessThan(2 * 1024 * 1024);
    await page.getByRole("button", { name: "Usuń" }).click();
    await expect(page.locator("img[src*='/avatars/']")).toHaveCount(0);
  });

  test("enable MFA (TOTP)", async ({ page }) => {
    await login(page);
    await page.goto("/pl/settings/security");
    await expect(page.getByTestId("role-badge")).toHaveText("Użytkownik");
    await page.getByRole("button", { name: "Włącz MFA" }).click();
    totpSecret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
    expect(totpSecret).toMatch(/^[A-Z2-7]+=*$/);
    await page.getByLabel("Kod z aplikacji").fill(code());
    await page.getByRole("button", { name: "Potwierdź i włącz" }).click();
    await expect(page.getByText("MFA zostało włączone.")).toBeVisible();
  });

  test("login now requires the TOTP code; wrong code is rejected", async ({ page }) => {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Hasło", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).toHaveURL(/\/pl\/auth\/mfa/);
    await page.getByLabel("Kod z aplikacji uwierzytelniającej").fill("000000");
    await page.getByRole("button", { name: "Potwierdź" }).click();
    // Zły kod jest zawsze odrzucony (przy zmianie IP Supabase odrzuca go wcześniej, innym komunikatem).
    await expect(page.getByText(/Nieprawidłowy lub wygasły kod\.|Połączenie zmieniło sieć/)).toBeVisible();
    await expect(page).toHaveURL(/\/pl\/auth\/mfa/);
    await submitMfaCode(page);
    await page.goto("/pl/settings/security");
    await expect(page.getByText("hasło + MFA")).toBeVisible();
  });

  test("sidebar: labeled settings link and logout clear the session", async ({ page }) => {
    await login(page, true);
    await page.goto("/pl");
    // Zalogowana osoba widzi osobiste powitanie; po wylogowaniu wraca ogólne.
    await expect(page.getByTestId("dashboard-greeting")).toHaveText(/^Cześć, .+! 👋$/);
    await page.getByTestId("user-menu").getByRole("link", { name: "Ustawienia" }).click();
    await expect(page).toHaveURL(/\/pl\/settings\/profile/, { timeout: 15_000 });
    await page.goto("/pl");
    await page.getByRole("button", { name: "Wyloguj" }).click();
    // Już jesteśmy na /pl: czekamy na koniec wylogowania (menu pokazuje „Zaloguj”).
    await expect(page.getByTestId("anon-menu")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("dashboard-greeting")).toHaveText("Witaj w FPV HUB");
    await page.goto("/pl/settings/profile");
    await expect(page).toHaveURL(/\/pl\/auth\/login/);
  });

  test("logout button with text is visible in settings", async ({ page }) => {
    await login(page, true);
    await page.goto("/pl/settings/security");
    await page.getByTestId("sign-out").click();
    await expect(page).toHaveURL(/\/pl$/, { timeout: 15_000 });
    await expect(page.getByTestId("anon-menu")).toBeVisible();
  });

  test("phone: logout from the „Więcej” drawer", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, true);
    await page.goto("/pl");
    await page.getByRole("button", { name: "Więcej" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Ustawienia" }).click();
    await expect(page).toHaveURL(/\/pl\/settings\/profile/, { timeout: 15_000 });
    await page.getByRole("button", { name: "Więcej" }).click();
    const drawer = page.getByRole("dialog");
    await drawer.getByRole("button", { name: "Wyloguj" }).click();
    await expect(page).toHaveURL(/\/pl$/, { timeout: 15_000 });
    await expect(page.getByRole("banner").getByRole("link", { name: "Zaloguj" })).toBeVisible();
    await page.goto("/pl/settings/profile");
    await expect(page).toHaveURL(/\/pl\/auth\/login/);
  });
});

test.describe("sign-up via form (test project only)", () => {
  test.skip(process.env.E2E_SIGNUP !== "1", "set E2E_SIGNUP=1 on a test project with email confirmation disabled");
  test("register → lands on the home page with the skippable start card", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop");
    const id = Date.now().toString(36);
    await page.goto("/pl/auth/register");
    await page.getByLabel("Nazwa użytkownika").fill(`e2e_${id}`);
    await page.getByLabel("E-mail").fill(`fpvtest-signup-${id}@example.com`);
    await page.getByLabel("Hasło", { exact: true }).fill(`Pilot${id}9x`);
    await page.getByLabel("Powtórz hasło").fill(`Pilot${id}9x`);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Załóż konto" }).click();
    await expect(page).toHaveURL(/\/pl$/, { timeout: 20_000 });
    await expect(page.getByTestId("start-card")).toBeVisible({ timeout: 20_000 });
    await deleteTestUsers("signup");
  });
});
