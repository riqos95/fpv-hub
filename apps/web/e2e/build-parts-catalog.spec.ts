import { type Browser, type Page, expect, test } from "@playwright/test";
import { Secret, TOTP } from "otpauth";
import { createTestUser, deleteTestUsers, managementAvailable, sql, type TestUser } from "../../../supabase/tests/helpers/management";

/**
 * Części wpisane w buildzie rozbudowują bazę części (prawdziwy Supabase):
 *  - autor wpisuje nową część (nazwa + producent) → po zapisie jest w bazie: publiczna, „Z buildu”, niezweryfikowana,
 *  - wyszukiwarka w edytorze znajduje ją po „producent nazwa” i nie tworzy duplikatu,
 *  - moderator z MFA usuwa wpis w panelu; build zachowuje nazwę części jako tekst (audit log).
 * Części tworzone przez konta testowe usuwa deleteTestUsers.
 */
const TAG = "bpcat";

async function one<T>(query: string): Promise<T> {
  const [row] = await sql<T>(query);
  if (!row) throw new Error(`no rows: ${query}`);
  return row;
}

test.describe("parts typed in builds grow the parts database (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  test.describe.configure({ mode: "serial" });

  let alice: TestUser;
  let mod: TestUser;
  let totpSecret = "";
  const code = () => new TOTP({ secret: Secret.fromBase32(totpSecret), digits: 6, period: 30 }).generate();
  const stamp = Date.now();
  const partName = `Kamerka E2E ${stamp}`;
  const maker = "E2Emaker";
  let componentId = "";
  let firstBuildId = "";

  test.beforeAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    alice = await createTestUser(TAG);
    mod = await createTestUser(TAG);
    await sql(`insert into public.user_roles (user_id, role) values ('${mod.id}', 'moderator')`);
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    await deleteTestUsers(TAG);
  });
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "flow runs once (desktop)"));

  async function login(page: Page, u: TestUser) {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(u.email);
    await page.getByLabel("Hasło", { exact: true }).fill(u.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).not.toHaveURL(/\/auth\/login/, { timeout: 20_000 });
  }

  async function newBuild(page: Page, name: string) {
    await page.goto("/pl/builds/new");
    const editor = page.getByTestId("build-editor");
    await editor.getByLabel("Nazwa").fill(name);
    await editor.getByLabel("Rozmiar").selectOption("5inch");
    return page.getByTestId("editor-part");
  }

  test("a new part typed in a build lands in the parts database", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await login(page, alice);
    const rows = await newBuild(page, `E2E build z nową częścią ${stamp}`);
    // Wiersz kamery (domyślne miejsca: rama, FC, ESC, silniki, śmigła, kamera…): wybieramy rodzaj jawnie.
    const row = rows.nth(0);
    await row.getByLabel("Rodzaj").selectOption("camera");
    // Producent wpisany też w nazwie: w bazie zostaje sama nazwa (jak w katalogu).
    await row.getByTestId("part-search").fill(`${maker} ${partName}`);
    await row.getByTestId("part-manufacturer").fill(maker);
    await row.getByTestId("part-price").fill("150");
    await page.getByTestId("build-save").click();
    await expect(page).toHaveURL(/\/pl\/builds\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    firstBuildId = page.url().split("/").pop()!;

    const c = await one<{ id: string; name: string; manufacturer: string; status: string; from_build: boolean; verified: boolean; created_by: string }>(
      `select id, name, manufacturer, status, from_build, verified, created_by from public.components where name = '${partName}'`,
    );
    expect(c).toMatchObject({ name: partName, manufacturer: maker, status: "approved", from_build: true, verified: false, created_by: alice.id });
    componentId = c.id;

    // Część w buildzie prowadzi do strony części z oznaczeniem „Z buildu”.
    await page.getByTestId("build-parts").getByRole("link", { name: partName }).click();
    await expect(page).toHaveURL(new RegExp(`/pl/components/${componentId}$`));
    await expect(page.getByTestId("from-build-badge")).toHaveText("Z buildu");
    await expect(page.getByTestId("component-from-build-note")).toBeVisible();
    // Brak ceny katalogowej → cena z buildów (mediana), z wyjaśnieniem.
    await expect(page.getByTestId("component-price")).toContainText(/150.*z buildów/);
    await expect(page.getByTestId("component-build-price-note")).toContainText("1 opublikowanym buildzie");
    await context.close();

    // Gość widzi ją w publicznej bazie części.
    const anon = await browser.newContext();
    const anonPage = await anon.newPage();
    await anonPage.goto(`/pl/components?q=${encodeURIComponent(partName)}`);
    const card = anonPage.getByTestId("component-card").filter({ hasText: partName });
    await expect(card).toBeVisible();
    await expect(card.getByTestId("from-build-badge")).toBeVisible();
    await expect(card.getByTestId("component-card-price")).toContainText(/150.*z buildów/);
    await anon.close();
  });

  test("the next build finds it by manufacturer + name, without a duplicate", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await login(page, alice);
    const rows = await newBuild(page, `E2E drugi build ${stamp}`);
    const row = rows.nth(0);
    await row.getByLabel("Rodzaj").selectOption("camera");
    await row.getByTestId("part-search").fill(`${maker} ${partName.split(" ").slice(0, 2).join(" ")}`);
    const option = row.getByTestId("picker-option").filter({ hasText: partName });
    await expect(option).toContainText("(z buildów)");
    await option.click();
    await expect(row.getByTestId("part-selected")).toContainText(partName);
    // Cena podpowiedziana z innych buildów; autor ją zmienia.
    await expect(row.getByTestId("part-price")).toHaveValue("150");
    await row.getByTestId("part-price").fill("250");
    await page.getByTestId("build-save").click();
    await expect(page).toHaveURL(/\/pl\/builds\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const n = await one<{ n: number }>(`select count(*)::int as n from public.components where name = '${partName}'`);
    expect(n.n).toBe(1);
    const uses = await one<{ n: number }>(`select count(*)::int as n from public.build_components where component_id = '${componentId}'`);
    expect(uses.n).toBe(2);
    // Mediana z dwóch buildów: (150 + 250) / 2.
    await page.goto(`/pl/components/${componentId}`);
    await expect(page.getByTestId("component-price")).toContainText(/200.*z buildów/);
    await expect(page.getByTestId("component-build-price-note")).toContainText("2 opublikowanych buildach");
    await context.close();
  });

  async function loginModWithMfa(browser: Browser) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await login(page, mod);
    await page.goto("/pl/settings/security");
    await page.getByRole("button", { name: "Włącz MFA" }).click();
    totpSecret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
    // Supabase odrzuca weryfikację, gdy adres IP zmieni się w trakcie (proxy w CI/sandboxie): ponawiamy, jak radzi komunikat.
    for (let i = 0; i < 3; i++) {
      await page.getByLabel("Kod z aplikacji").fill(code());
      await page.getByRole("button", { name: "Potwierdź i włącz" }).click();
      const ok = await page.getByText("MFA zostało włączone.").waitFor({ timeout: 8_000 }).then(() => true).catch(() => false);
      if (ok) break;
    }
    await expect(page.getByText("MFA zostało włączone.")).toBeVisible();
    return { page, close: () => context.close() };
  }

  test("moderator removes the part; builds keep its name", async ({ browser }) => {
    const { page, close } = await loginModWithMfa(browser);
    await page.goto("/pl/admin/submissions");
    const item = page.getByTestId("build-part-item").filter({ hasText: partName });
    await expect(item).toBeVisible();
    await expect(item).toContainText(maker);
    await expect(item.getByTestId("build-part-uses")).toHaveText("w 2 buildach");
    // Dane od autorów buildów: ceny, liczba sztuk, notatka oraz gotowe wyszukiwania w sklepach.
    await expect(item.getByTestId("part-uses")).toContainText(/150,00.*za sztukę/);
    await expect(item.getByTestId("part-uses")).toContainText(/250,00.*za sztukę/);
    await expect(item.getByTestId("part-uses").getByRole("link").first()).toHaveAttribute("href", /\/pl\/builds\//);
    await expect(item.getByTestId("part-search-links").getByRole("link", { name: "Google", exact: true })).toHaveAttribute("href", new RegExp(`google\\.com/search\\?q=${encodeURIComponent(maker)}`));
    await expect(item.getByTestId("build-part-edit")).toHaveCount(0); // edycja i weryfikacja: tylko owner
    await item.getByTestId("build-part-delete").click();
    await item.getByTestId("build-part-delete-confirm").click();
    await expect(page.getByTestId("build-part-item").filter({ hasText: partName })).toHaveCount(0);

    expect(await sql(`select 1 from public.components where id = '${componentId}'`)).toEqual([]);
    const parts = await sql<{ custom_name: string; component_id: string | null }>(
      `select custom_name, component_id from public.build_components where build_id in (select id from public.builds where author_id = '${alice.id}')`,
    );
    expect(parts).toHaveLength(2);
    for (const p of parts) expect(p).toEqual({ custom_name: `${maker} ${partName}`, component_id: null });
    const audit = await sql<{ action: string }>(
      `select action from public.admin_audit_log where actor_id = '${mod.id}' and action = 'component.delete_build_part'`,
    );
    expect(audit).toHaveLength(1);

    await page.goto(`/pl/builds/${firstBuildId}`);
    await expect(page.getByTestId("build-parts")).toContainText(`${maker} ${partName}`);
    await close();
  });
});
