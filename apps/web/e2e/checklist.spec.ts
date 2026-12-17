import { type Page, expect, test } from "@playwright/test";
import {
  createTestUser,
  deleteTestUsers,
  managementAvailable,
  sql,
  type TestUser,
} from "../../../supabase/tests/helpers/management";

/**
 * Lista przed lotem: odhaczanie bez konta (stan w przeglądarce, wygasa po 12 h),
 * „Nowy lot” z cofnięciem, własne punkty w bazie tylko dla zalogowanych i tylko własne.
 */
const KEY = "fpv.checklist.v1";

test.describe("pre-flight checklist", () => {
  test("ticks items, keeps them after reload, resets with undo", async ({
    page,
  }) => {
    await page.goto("/pl/checklist");
    await expect(
      page.getByRole("heading", { level: 1, name: "Lista przed lotem" }),
    ).toBeVisible();
    const progress = page.getByTestId("checklist-progress");
    await expect(progress).toHaveText("0 z 28");

    await page.getByLabel("Apteczka").check();
    await page.getByLabel("Failsafe sprawdzony").check();
    await expect(progress).toHaveText("2 z 28");
    await expect(page.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "2",
    );

    await page.reload();
    await expect(page.getByLabel("Apteczka")).toBeChecked();
    await expect(progress).toHaveText("2 z 28");

    await page.getByLabel("Apteczka").uncheck();
    await expect(progress).toHaveText("1 z 28");

    await page.getByTestId("checklist-reset").click();
    await expect(progress).toHaveText("0 z 28");
    await expect(page.getByLabel("Failsafe sprawdzony")).not.toBeChecked();
    await page.getByTestId("checklist-undo").click();
    await expect(page.getByLabel("Failsafe sprawdzony")).toBeChecked();
    await expect(page.getByTestId("checklist-login")).toBeVisible();
    await expect(page.getByTestId("checklist-add-pack")).toHaveCount(0);
  });

  test("shows 'ready' when the on-site section is done", async ({ page }) => {
    await page.goto("/pl/checklist");
    const section = page.getByTestId("checklist-preflight");
    const boxes = section.getByRole("checkbox");
    await expect(boxes).toHaveCount(12);
    for (const box of await boxes.all()) await box.check();
    await expect(page.getByTestId("checklist-ready")).toContainText(
      "Gotowe do startu",
    );
  });

  test("forgets ticks from a previous day", async ({ page }) => {
    await page.goto("/pl/checklist");
    await page.evaluate(
      (key) =>
        localStorage.setItem(
          key,
          JSON.stringify({
            checked: ["d:pack.firstAid"],
            startedAt: Date.now() - 13 * 3_600_000,
          }),
        ),
      KEY,
    );
    await page.reload();
    await expect(page.getByTestId("checklist-progress")).toHaveText("0 z 28");
    await expect(page.getByLabel("Apteczka")).not.toBeChecked();
  });

  test("is linked from the cheat sheet", async ({ page }) => {
    await page.goto("/pl/cheatsheet");
    await page.getByTestId("checklist-link").click();
    await expect(page).toHaveURL(/\/pl\/checklist$/);
  });
});

test.describe("pre-flight checklist: own items (Supabase)", () => {
  test.skip(
    !process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable,
    "needs Supabase project + management token",
  );
  test.describe.configure({ mode: "serial" });
  const TAG = "chkl";
  let alice: TestUser;
  let bob: TestUser;

  test.beforeAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    alice = await createTestUser(TAG);
    bob = await createTestUser(TAG);
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    await deleteTestUsers(TAG);
  });
  test.beforeEach(({}, info) =>
    test.skip(info.project.name !== "desktop", "flow runs once (desktop)"),
  );

  async function login(page: Page, u: TestUser) {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(u.email);
    await page.getByLabel("Hasło", { exact: true }).fill(u.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).not.toHaveURL(/\/auth\/login/, { timeout: 20_000 });
  }

  test("adds, ticks and deletes own items stored in the database", async ({
    browser,
  }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await login(page, alice);
    await page.goto("/pl/checklist");

    const form = page.getByTestId("checklist-add-pack");
    await form.getByRole("textbox").fill("  Zapasowe gogle <b>X</b>  ");
    await form.getByRole("button", { name: "Dodaj" }).click();
    const label = page.getByRole("checkbox", { name: "Zapasowe gogle <b>X</b>" });
    await expect(label).toBeAttached();
    await expect(page.getByTestId("checklist-progress")).toHaveText("0 z 29");
    await expect(page.getByTestId("checklist-limit")).toHaveText(
      "Własne punkty: 1 z 40.",
    );
    // Tekst jako zwykły tekst, bez HTML.
    await expect(page.locator("b", { hasText: "X" })).toHaveCount(0);

    const [row] = await sql<{ user_id: string; label: string }>(
      `select user_id, label from public.checklist_items where user_id = '${alice.id}'`,
    );
    expect(row).toEqual({
      user_id: alice.id,
      label: "Zapasowe gogle <b>X</b>",
    });

    await label.check();
    await page.reload();
    await expect(page.getByRole("checkbox", { name: "Zapasowe gogle <b>X</b>" })).toBeChecked();
    await expect(page.getByTestId("checklist-progress")).toHaveText("1 z 29");

    // Bob nie widzi punktów Alicji.
    const bobCtx = await browser.newContext();
    const bobPage = await bobCtx.newPage();
    await login(bobPage, bob);
    await bobPage.goto("/pl/checklist");
    await expect(bobPage.getByTestId("checklist-progress")).toHaveText(
      "0 z 28",
    );
    await expect(bobPage.getByText("Zapasowe gogle")).toHaveCount(0);
    await bobCtx.close();

    await page
      .getByRole("button", { name: "Usuń punkt „Zapasowe gogle <b>X</b>”" })
      .click();
    await expect(page.getByText("Zapasowe gogle")).toHaveCount(0);
    await expect(page.getByTestId("checklist-progress")).toHaveText("0 z 28");
    await expect
      .poll(
        async () =>
          (
            await sql<{ n: number }>(
              `select count(*)::int n from public.checklist_items where user_id = '${alice.id}'`,
            )
          )[0]?.n,
      )
      .toBe(0);
    await ctx.close();
  });
});
