import { type Browser, type TestInfo, expect, test } from "./fixtures";
import { createTestUser, deleteTestUsers, managementAvailable, sql, type TestUser } from "../../../supabase/tests/helpers/management";

/** „Wspólne loty”: włączenie, lista z odległością, wiadomość, profil, wyłączenie. Konta testowe znikają po teście. */
const TAG = "crew";
const hasSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
test.describe.configure({ mode: "serial" });

test("guest sees an invitation to log in, not the list", async ({ page }) => {
  test.skip(!hasSupabase, "needs Supabase");
  await page.goto("/pl/crew");
  await expect(page.getByTestId("crew-guest").getByRole("link", { name: "Zaloguj się" })).toHaveAttribute("href", /next=/);
  await expect(page.getByTestId("crew-list")).toHaveCount(0);
});

test.describe("crew (Supabase)", () => {
  test.skip(!hasSupabase || !managementAvailable, "needs Supabase project + management token");
  test.beforeEach(({}, info) => test.skip(info.project.name !== "mobile", "flow runs once (mobile)"));
  let ala: TestUser;
  let ben: TestUser;
  const active = (info: TestInfo) => info.project.name === "mobile";

  test.beforeAll(async ({}, info) => {
    if (!active(info)) return;
    await deleteTestUsers(TAG);
    [ala, ben] = await Promise.all([createTestUser(TAG), createTestUser(TAG)]);
    await sql(`update public.profiles set location = 'Warszawa, Mokotów' where id = '${ala.id}'`);
  });
  test.afterAll(async ({}, info) => {
    if (active(info)) await deleteTestUsers(TAG);
  });

  async function as(browser: Browser, user: TestUser) {
    const page = await (await browser.newContext(test.info().project.use)).newPage();
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Hasło", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).toHaveURL(/\/pl$/, { timeout: 20_000 });
    await page.goto("/pl/crew");
    return page;
  }

  test("pilots find each other by town and can turn it off", async ({ browser }) => {
    test.setTimeout(120_000);
    const [a, b] = await Promise.all([as(browser, ala), as(browser, ben)]);

    // Podpowiedź z profilu nie włącza niczego sama.
    await expect(a.getByLabel("Miasto lub miejscowość")).toHaveValue("Warszawa");
    expect((await sql<{ n: number }>(`select count(*)::int n from public.crew_profiles where user_id = '${ala.id}'`))[0]!.n).toBe(0);
    await a.getByLabel("Notatka").fill("Latam w weekendy");
    await a.getByRole("button", { name: "Pokaż mnie na liście" }).tap();
    await expect(a.getByText("Zapisano. Widać Cię na liście.")).toBeVisible({ timeout: 15_000 });

    // Miasto musi być z listy; wpisywanie bez polskich znaków działa.
    const city = b.getByLabel("Miasto lub miejscowość");
    await city.fill("prusz");
    await b.getByRole("button", { name: "Pokaż mnie na liście" }).tap();
    await expect(b.getByText("Wybierz miejscowość z listy.")).toBeVisible();
    await city.fill("prusz");
    await b.getByRole("option", { name: /Pruszków/ }).tap();
    await b.getByRole("button", { name: "Pokaż mnie na liście" }).tap();

    const row = b.getByTestId("crew-list").getByRole("listitem").filter({ hasText: ala.username });
    await expect(row).toContainText("Warszawa", { timeout: 15_000 });
    await expect(row).toContainText("ok. 15 km");
    await expect(row).toContainText("Latam w weekendy");
    await expect(row.getByRole("link", { name: "Napisz" })).toHaveAttribute("href", `/pl/messages/${ala.username}`);
    expect(await b.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await b.goto(`/pl/u/${ala.username}`);
    await expect(b.getByTestId("crew-badge")).toHaveText("Szuka ekipy: Warszawa");

    await a.getByRole("button", { name: "Wyłącz" }).tap();
    await expect(a.getByText("Wyłączono. Nie ma Cię już na liście.")).toBeVisible({ timeout: 15_000 });
    await b.reload();
    await expect(b.getByTestId("crew-badge")).toHaveCount(0);
    await b.goto("/pl/crew?r=all");
    await expect(b.getByText(ala.username)).toHaveCount(0);
    await Promise.all([a.context().close(), b.context().close()]);
  });
});
