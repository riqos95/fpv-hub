import { type Page, expect, test } from "@playwright/test";
import sharp from "sharp";
import { createTestUser, deleteTestUsers, managementAvailable, removeUserFiles, sql, type TestUser } from "../../../supabase/tests/helpers/management";

/**
 * Zgłaszanie części: niezalogowany trafia do logowania; zalogowany wysyła zgłoszenie z linkiem do źródła,
 * widzi je jako „czeka na moderację” (publicznie niewidoczne), może je usunąć.
 * Zatwierdzanie wymaga MFA (aal2): sprawdzają je pgTAP i testy API (odmowa bez MFA).
 */
const TAG = "subm";
const photoPromise = sharp({ create: { width: 1200, height: 900, channels: 3, background: { r: 40, g: 90, b: 160 } } })
  .png()
  .toBuffer();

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
    if (alice) await removeUserFiles(alice, "component-media");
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
    // Wiele kroków (logowanie, 3 wysyłki formularza, kompresja i upload zdjęcia): przy równoległych testach > 30 s.
    test.setTimeout(60_000);
    await login(page, alice);
    await page.goto("/pl/components/submit");
    const form = page.getByTestId("submit-component-form");

    // Bez linku do źródła zgłoszenie nie przejdzie.
    await form.getByLabel("Kategoria").selectOption({ label: "Silniki" });
    await form.getByLabel("Producent").fill("Test");
    await form.getByLabel("Nazwa").fill(partName);
    await form.getByLabel("KV (KV)").fill("1950");
    await form.getByLabel("Cena za sztukę w zł (opcjonalnie)").fill("129,90");
    await page.getByTestId("submit-component").click();
    await expect(form.getByText("Podaj link do źródła specyfikacji.")).toBeVisible();

    await form.getByLabel("Źródło specyfikacji (link)").fill("http://example.com/silnik");
    await page.getByTestId("submit-component").click();
    await expect(form.getByText("Podaj adres zaczynający się od https://", { exact: false })).toBeVisible();

    await form.getByLabel("Źródło specyfikacji (link)").fill("https://example.com/silnik");
    // Własne zdjęcie: bez oświadczenia „moje zdjęcie” formularz nie wyśle zgłoszenia.
    await page.getByTestId("photo-input").setInputFiles({ name: "silnik.png", mimeType: "image/png", buffer: await photoPromise });
    await page.getByTestId("submit-component").click();
    await expect(form.getByText("Potwierdź, że to Twoje zdjęcie")).toBeVisible();
    await page.getByTestId("photo-own").check();
    await page.getByTestId("submit-component").click();
    await expect(page.getByTestId("submit-component-sent")).toBeVisible({ timeout: 15_000 });

    const mine = page.getByTestId("my-submission").filter({ hasText: partName });
    await expect(mine).toBeVisible();
    await expect(mine.getByTestId("my-submission-status")).toHaveText("Czeka na moderację");

    await expect(mine.getByTestId("part-thumb")).toHaveAttribute("data-has-photo", "1");
    const [row] = await sql<{ id: string; status: string; verified: boolean; specs: { kv?: number }; image_path: string; image_thumb_path: string; price: string }>(
      `select id, status, verified, specs, price_pln::text as price, image_path, image_thumb_path from public.components where name = '${partName}'`,
    );
    expect(row).toMatchObject({ status: "pending", verified: false, specs: { kv: 1950 }, price: "129.90" });
    expect(row!.image_path).toMatch(new RegExp(`^${alice.id}/${row!.id}/\\d+\\.(webp|jpg)$`));
    expect(row!.image_thumb_path).toMatch(/-t\.(webp|jpg)$/);

    // Autor widzi stronę zgłoszenia z informacją o moderacji; publiczna lista go nie pokazuje.
    await mine.getByRole("link", { name: partName }).click();
    await expect(page.getByTestId("component-pending-note")).toBeVisible();
    const hero = page.getByTestId("part-thumb").first().locator("img");
    await expect.poll(() => hero.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(1200);
    await expect(page.getByTestId("component-source")).toHaveAttribute("href", "https://example.com/silnik");
    await page.goto(`/pl/components?q=${encodeURIComponent("E2E zgłoszony")}`);
    await expect(page.getByTestId("component-card")).toHaveCount(0);

    await page.goto("/pl/components/submit");
    page.once("dialog", (d) => d.accept());
    await page.getByTestId("my-submission").filter({ hasText: partName }).getByTestId("submission-delete").click();
    await expect(page.getByTestId("my-submission").filter({ hasText: partName })).toHaveCount(0);
    const [left] = await sql<{ n: number; files: number }>(
      `select (select count(*)::int from public.components where name = '${partName}') as n,
              (select count(*)::int from storage.objects where bucket_id = 'component-media' and name like '${alice.id}/%') as files`,
    );
    expect(left).toEqual({ n: 0, files: 0 });
  });
});
