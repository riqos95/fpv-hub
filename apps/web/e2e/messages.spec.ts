import { type Browser, type Page, expect, test } from "@playwright/test";
import { createTestUser, deleteTestUsers, managementAvailable, sql, type TestUser } from "../../../supabase/tests/helpers/management";

/** Wiadomości prywatne: dwie osoby na dwóch telefonach, licznik, zgłoszenie, usunięcie i blokada. */
const TAG = "pmsg";
test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
test.describe.configure({ mode: "serial" });
test.beforeEach(({}, info) => test.skip(info.project.name !== "mobile", "flow runs once (mobile)"));

let ala: TestUser;
let ben: TestUser;

test.beforeAll(async ({}, info) => {
  if (info.project.name !== "mobile") return;
  await deleteTestUsers(TAG);
  [ala, ben] = await Promise.all([createTestUser(TAG), createTestUser(TAG)]);
});
test.afterAll(async ({}, info) => {
  if (info.project.name !== "mobile") return;
  // Zgłoszenie zostaje w bazie po usunięciu konta (dla moderacji), więc testowe usuwamy sami.
  if (ala && ben) await sql(`delete from public.reports where reporter_id in ('${ala.id}', '${ben.id}')`);
  await deleteTestUsers(TAG);
});

async function as(browser: Browser, user: TestUser) {
  const context = await browser.newContext(test.info().project.use);
  const page: Page = await context.newPage();
  page.on("dialog", (d) => void d.accept());
  await page.goto("/pl/auth/login");
  await page.getByLabel("E-mail").fill(user.email);
  await page.getByLabel("Hasło", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page).toHaveURL(/\/pl$/, { timeout: 20_000 });
  return { page, close: () => context.close() };
}
const write = async (page: Page, text: string) => {
  await page.getByTestId("message-form").getByRole("textbox").fill(text);
  await page.getByTestId("message-form").getByRole("button", { name: "Wyślij" }).tap();
};

test("guest is sent to login", async ({ page }) => {
  await page.goto("/pl/messages");
  await expect(page).toHaveURL(/\/auth\/login\?next=/);
});

test("two people talk; report, delete and block work", async ({ browser }) => {
  test.setTimeout(150_000);
  const [a, b] = await Promise.all([as(browser, ala), as(browser, ben)]);

  await a.page.goto(`/pl/u/${ben.username}`);
  await a.page.getByTestId("write-message").tap();
  await expect(a.page).toHaveURL(new RegExp(`/pl/messages/${ben.username}$`));
  await write(a.page, "Cześć! Latamy w sobotę?");
  await expect(a.page.getByTestId("message")).toHaveText([/Latamy w sobotę/], { timeout: 15_000 });
  await expect(a.page.getByTestId("message-form").getByRole("textbox")).toHaveValue("");

  // Godzina w czasie polskim (serwer działa w UTC).
  const sent = new Date((await a.page.getByTestId("message").locator("time").getAttribute("datetime"))!);
  await expect(a.page.getByTestId("message").locator("time")).toContainText(sent.toLocaleTimeString("pl", { timeZone: "Europe/Warsaw", hour: "2-digit", minute: "2-digit" }));

  // Odbiorca: licznik na ikonie, lista rozmów, otwarcie gasi licznik.
  await b.page.goto("/pl/ranks");
  await expect(b.page.getByTestId("mobile-header").getByTestId("message-count")).toHaveText("1", { timeout: 15_000 });
  await b.page.getByTestId("mobile-header").getByTestId("message-link").tap();
  await b.page.getByTestId("conversation-list").getByRole("link", { name: "Latamy w sobotę" }).tap();
  await expect(b.page.getByTestId("message")).toHaveCount(1);
  await expect(b.page.getByTestId("mobile-header").getByTestId("message-count")).toHaveCount(0, { timeout: 15_000 });

  // Odpowiedź pojawia się u pierwszej osoby bez odświeżania.
  await write(b.page, "Jasne, https://example.com/miejsce");
  await expect(a.page.getByTestId("message").nth(1)).toContainText("Jasne", { timeout: 20_000 });
  await expect(a.page.getByTestId("message").nth(1).getByRole("link")).toHaveAttribute("href", "https://example.com/miejsce");
  await expect(a.page.getByTestId("message-form")).toBeInViewport();

  // Zgłoszenie: moderacja dostaje kopię tylko tej wiadomości.
  await b.page.getByTestId("message").first().getByRole("button", { name: "Zgłoś wiadomość" }).tap();
  const dialog = b.page.getByTestId("report-dialog");
  await dialog.getByRole("radio").first().check();
  await dialog.getByRole("button", { name: "Wyślij zgłoszenie" }).tap();
  await expect.poll(async () => (await sql<{ evidence: string }>(`select evidence from public.reports where reporter_id = '${ben.id}'`))[0]?.evidence).toBe("Cześć! Latamy w sobotę?");
  await b.page.goto(`/pl/messages/${ala.username}`);

  // Tuż po wejściu na stronę przycisk może jeszcze nie działać (wolna maszyna testowa): ponawiamy.
  await expect(async () => {
    if ((await b.page.getByTestId("message").count()) > 1) await b.page.getByTestId("message").nth(1).getByRole("button", { name: "Usuń wiadomość" }).tap();
    await expect(b.page.getByTestId("message")).toHaveCount(1, { timeout: 4_000 });
  }).toPass({ timeout: 25_000 });
  expect((await sql<{ n: number }>(`select count(*)::int as n from public.messages where sender_id = '${ben.id}'`))[0]!.n).toBe(0);

  // Blokada działa w obie strony; odblokowanie przywraca rozmowę.
  await b.page.getByTestId("block-user").tap();
  await expect(b.page.getByTestId("blocked-note")).toBeVisible();
  await write(a.page, "Halo?");
  await expect(a.page.getByText("Nie możesz pisać do tej osoby.")).toBeVisible();
  await b.page.getByTestId("block-user").tap();
  await expect(b.page.getByTestId("message-form")).toBeVisible();
  await write(a.page, "Halo znowu");
  await expect(b.page.getByTestId("message").filter({ hasText: "Halo znowu" })).toBeVisible({ timeout: 20_000 });
  await Promise.all([a.close(), b.close()]);
});
