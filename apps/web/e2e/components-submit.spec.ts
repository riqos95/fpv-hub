import { type Page, expect, test } from "@playwright/test";
import { createTestUser, deleteTestUsers, managementAvailable, sql, type TestUser } from "../../../supabase/tests/helpers/management";

/**
 * Zgłaszanie części: niezalogowany trafia do logowania; zalogowany wysyła zgłoszenie z linkiem do źródła,
 * widzi je jako „czeka na moderację” (publicznie niewidoczne), może je usunąć.
 * Zatwierdzanie wymaga MFA (aal2): sprawdzają je pgTAP i testy API (odmowa bez MFA).
 */
const TAG = "subm";

test.describe("component submissions (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  test.describe.configure({ mode: "serial" });
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "flow runs once (desktop)"));

  let alice: TestUser;
  const partName = `E2E zgłoszony silnik ${Date.now()}`;

  test.beforeAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    alice = await createTestUser(TAG);
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    await deleteTestUsers(TAG);
  });

  async function login(page: Page, u: TestUser) {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(u.email);
    await page.getByLabel("Hasło", { exact: true }).fill(u.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).not.toHaveURL(/\/auth\/login/, { timeout: 20_000 });
  }

  test("guest is sent to login from the submit page", async ({ page }) => {
    await page.goto("/pl/components");
    await page.getByTestId("submit-component-link").click();
    await expect(page).toHaveURL(/\/pl\/auth\/login\?next=%2Fcomponents%2Fsubmit/);
  });

  test("user submits a part, sees it pending, and deletes it", async ({ page }) => {
    await login(page, alice);
    await page.goto("/pl/components/submit");
    const form = page.getByTestId("submit-component-form");

    // Bez linku do źródła zgłoszenie nie przejdzie.
    await form.getByLabel("Kategoria").selectOption({ label: "Silniki" });
    await form.getByLabel("Producent").fill("Test");
    await form.getByLabel("Nazwa").fill(partName);
    await form.getByLabel("KV (KV)").fill("1950");
    await page.getByTestId("submit-component").click();
    await expect(form.getByText("Podaj link do źródła specyfikacji.")).toBeVisible();

    await form.getByLabel("Źródło specyfikacji (link)").fill("http://example.com/silnik");
    await page.getByTestId("submit-component").click();
    await expect(form.getByText("Podaj adres zaczynający się od https://", { exact: false })).toBeVisible();

    await form.getByLabel("Źródło specyfikacji (link)").fill("https://example.com/silnik");
    await page.getByTestId("submit-component").click();
    await expect(page.getByTestId("submit-component-sent")).toBeVisible({ timeout: 15_000 });

    const mine = page.getByTestId("my-submission").filter({ hasText: partName });
    await expect(mine).toBeVisible();
    await expect(mine.getByTestId("my-submission-status")).toHaveText("Czeka na moderację");

    const [row] = await sql<{ id: string; status: string; verified: boolean; specs: { kv?: number } }>(
      `select id, status, verified, specs from public.components where name = '${partName}'`,
    );
    expect(row).toMatchObject({ status: "pending", verified: false, specs: { kv: 1950 } });

    // Autor widzi stronę zgłoszenia z informacją o moderacji; publiczna lista go nie pokazuje.
    await mine.getByRole("link", { name: partName }).click();
    await expect(page.getByTestId("component-pending-note")).toBeVisible();
    await expect(page.getByTestId("component-source")).toHaveAttribute("href", "https://example.com/silnik");
    await page.goto(`/pl/components?q=${encodeURIComponent("E2E zgłoszony")}`);
    await expect(page.getByTestId("component-card")).toHaveCount(0);

    await page.goto("/pl/components/submit");
    page.once("dialog", (d) => d.accept());
    await page.getByTestId("my-submission").filter({ hasText: partName }).getByTestId("submission-delete").click();
    await expect(page.getByTestId("my-submission").filter({ hasText: partName })).toHaveCount(0);
    const [left] = await sql<{ n: number }>(`select count(*)::int as n from public.components where name = '${partName}'`);
    expect(left?.n).toBe(0);
  });
});
