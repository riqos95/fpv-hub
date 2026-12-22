import { expect, type Page, test } from "@playwright/test";
import { createTestUser, deleteTestUsers, managementAvailable, type TestUser } from "../../../supabase/tests/helpers/management";

/**
 * Pola formularzy nie zapraszają autouzupełniania danych osobowych (imię, adres, kontakty).
 * Wyjątek: logowanie i rejestracja (e-mail, hasło, nazwa użytkownika) – tam podpowiedzi są przydatne.
 */
const TEXT_FIELDS =
  'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]):not([type="color"]), textarea';

async function expectNoAutofill(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("main")).toBeVisible();
  const locator = page.locator(`main ${TEXT_FIELDS.split(", ").join(", main ")}`);
  // Listy najpierw pokazują zarys (streaming): czekamy na właściwy formularz.
  await expect(locator.first(), `${path}: no text fields found`).toBeVisible();
  const fields = await locator.evaluateAll((els) =>
    els.map((el) => ({ id: el.id || el.getAttribute("name") || el.outerHTML.slice(0, 60), ac: el.getAttribute("autocomplete") })),
  );
  for (const f of fields) expect(f.ac, `${path} → ${f.id}`).toBe("off");
}

test.describe("no personal-data autofill in public forms", () => {
  test("tools and search forms", async ({ page }) => {
    await expectNoAutofill(page, "/pl/techlab");
    test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, "lists need Supabase");
    await expectNoAutofill(page, "/pl/components");
    await expectNoAutofill(page, "/pl/knowledge");
  });

  test("login keeps useful autofill for e-mail and password", async ({ page }) => {
    test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, "auth needs Supabase");
    await page.goto("/pl/auth/login");
    await expect(page.getByLabel("E-mail")).toHaveAttribute("autocomplete", "email");
    await expect(page.getByLabel("Hasło", { exact: true })).toHaveAttribute("autocomplete", "current-password");
  });
});

test.describe("no personal-data autofill in signed-in forms (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  let user: TestUser;
  // Osobny użytkownik na projekt (desktop/tablet/mobile biegną równolegle).
  let tag = "";

  test.beforeAll(async ({}, info) => {
    tag = `autofill${info.project.name}`;
    await deleteTestUsers(tag);
    user = await createTestUser(tag);
  });
  test.afterAll(async () => {
    await deleteTestUsers(tag);
  });

  test("spot, build, part submission, profile and post forms", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Hasło", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).not.toHaveURL(/\/auth\/login/, { timeout: 20_000 });

    await expectNoAutofill(page, "/pl/spots/new");
    await expect(page.getByLabel("Nazwa", { exact: true })).toHaveAttribute("autocomplete", "off");
    await expectNoAutofill(page, "/pl/builds/new");
    await expectNoAutofill(page, "/pl/components/submit");
    await expectNoAutofill(page, "/pl/settings/profile");
    await expectNoAutofill(page, "/pl/community");
  });
});
