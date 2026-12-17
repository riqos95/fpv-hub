import { type Page, expect, test } from "@playwright/test";
import { Secret, TOTP } from "otpauth";
import { createTestUser, deleteTestUsers, managementAvailable, sql, type TestUser } from "../../../supabase/tests/helpers/management";

/**
 * „Zgłoś uwagę” end-to-end na prawdziwym Supabase:
 *  - gość otwiera formularz z nawigacji (desktop: pasek boczny, telefon: „Więcej”), strona źródłowa trafia do uwagi,
 *  - walidacja zbyt krótkiego tekstu, wysłanie bez konta (user_id = null),
 *  - zalogowany użytkownik: uwaga przypisana do konta,
 *  - moderator z MFA widzi uwagę w panelu, oznacza jako załatwioną, przywraca i usuwa (audit log).
 */
const PREFIX = "E2E-uwaga";

test.describe("feedback (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  const stamp = Date.now();

  // Sprzątanie w każdym teście osobno: testy jednego projektu mogą iść w różnych workerach.
  test.afterEach(async ({}, info) => {
    await sql(`delete from public.feedback where body like '${PREFIX} ${stamp}%${info.project.name}%'`);
  });

  async function openFromNav(page: Page) {
    const nav = page.getByRole("navigation", { name: "Nawigacja główna" }).filter({ visible: true }).first();
    const direct = page.getByTestId("feedback-link").filter({ visible: true });
    if (await direct.count()) {
      await direct.first().click();
    } else {
      await nav.getByRole("button", { name: /Więcej/ }).click();
      await page.getByRole("dialog").getByTestId("feedback-link").click();
    }
  }

  test("guest sends feedback from any page", async ({ page }, info) => {
    const body = `${PREFIX} ${stamp} gość ${info.project.name}: brakuje filtra po wadze`;
    await page.goto("/pl/techlab");
    await openFromNav(page);
    await expect(page).toHaveURL(/\/pl\/feedback\?from=%2Fpl%2Ftechlab$/);
    await expect(page.getByRole("heading", { name: "Zgłoś uwagę", level: 1 })).toBeVisible();

    await page.getByTestId("feedback-body").fill("abc");
    await page.getByTestId("feedback-submit").click();
    await expect(page.getByText("Napisz co najmniej 5 znaków.")).toBeVisible();

    await page.getByText("Błąd", { exact: true }).click();
    await page.getByTestId("feedback-body").fill(body);
    await page.getByTestId("feedback-submit").click();
    await expect(page.getByTestId("feedback-sent")).toBeVisible();

    const rows = await sql<{ kind: string; page_path: string | null; user_id: string | null; status: string }>(
      `select kind, page_path, user_id, status from public.feedback where body = '${body}'`,
    );
    expect(rows).toEqual([{ kind: "bug", page_path: "/pl/techlab", user_id: null, status: "new" }]);

    await page.getByRole("link", { name: "Wróć do strony" }).click();
    await expect(page).toHaveURL(/\/pl\/techlab$/);
  });

  test("logged-in user's feedback is linked to the account", async ({ page }, info) => {
    const tag = `fb${info.project.name.slice(0, 3)}`;
    const user = await createTestUser(tag);
    try {
      await loggedInFlow(page, user, info.project.name);
    } finally {
      await deleteTestUsers(tag);
    }
  });

  async function loggedInFlow(page: Page, user: TestUser, project: string) {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Hasło", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).not.toHaveURL(/\/auth\/login/, { timeout: 20_000 });

    const body = `${PREFIX} ${stamp} konto ${project}: dziennik lotów`;
    await page.goto("/pl/feedback");
    await page.getByTestId("feedback-body").fill(body);
    await page.getByTestId("feedback-submit").click();
    await expect(page.getByTestId("feedback-sent")).toBeVisible();
    const rows = await sql<{ kind: string; user_id: string; page_path: string | null }>(
      `select kind, user_id, page_path from public.feedback where body = '${body}'`,
    );
    expect(rows).toEqual([{ kind: "idea", user_id: user.id, page_path: null }]);

    // Zwykły użytkownik nie ma dostępu do panelu uwag.
    const res = await page.goto("/pl/admin/feedback");
    expect(res?.status()).toBe(404);
  }

  test.describe("moderator", () => {
    test.describe.configure({ mode: "serial" });
    let mod: TestUser;
    let totpSecret = "";
    const code = () => new TOTP({ secret: Secret.fromBase32(totpSecret), digits: 6, period: 30 }).generate();
    const modBody = `${PREFIX} ${stamp} do panelu: literówka w ściądze`;
    let feedbackId = "";

    test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "flow runs once (desktop)"));

    test("handles feedback in the admin panel", async ({ page }) => {
      mod = await createTestUser("fbmod");
      await sql(`insert into public.user_roles (user_id, role) values ('${mod.id}', 'moderator')`);
      const [row] = await sql<{ id: string }>(
        `insert into public.feedback (kind, body, page_path) values ('other', '${modBody}', '/pl/cheatsheet') returning id`,
      );
      feedbackId = row!.id;

      await page.goto("/pl/auth/login");
      await page.getByLabel("E-mail").fill(mod.email);
      await page.getByLabel("Hasło", { exact: true }).fill(mod.password);
      await page.getByRole("button", { name: "Zaloguj się" }).click();
      await expect(page).not.toHaveURL(/\/auth\/login/, { timeout: 20_000 });

      // Bez MFA panel uwag jest zablokowany.
      await page.goto("/pl/admin/feedback");
      await expect(page.getByTestId("admin-mfa-required")).toBeVisible();
      await expect(page.getByTestId("feedback-list")).toHaveCount(0);

      await page.goto("/pl/settings/security");
      await page.getByRole("button", { name: "Włącz MFA" }).click();
      totpSecret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
      await page.getByLabel("Kod z aplikacji").fill(code());
      await page.getByRole("button", { name: "Potwierdź i włącz" }).click();
      await expect(page.getByText("MFA zostało włączone.")).toBeVisible();

      await page.goto("/pl/admin");
      await expect(page.getByTestId("nav-new-feedback")).toBeVisible();
      await page.getByRole("navigation", { name: "Sekcje panelu" }).getByRole("link", { name: /Uwagi/ }).click();
      await expect(page).toHaveURL(/\/pl\/admin\/feedback$/);

      const item = page.getByTestId("feedback-item").filter({ hasText: modBody });
      await expect(item).toBeVisible();
      await expect(item).toContainText("Gość");
      await expect(item.getByTestId("feedback-page-link")).toHaveAttribute("href", "/pl/cheatsheet");

      await item.getByTestId("feedback-done").click();
      await expect(page.getByTestId("feedback-item").filter({ hasText: modBody })).toHaveCount(0);

      await page.goto("/pl/admin/feedback?status=done");
      const doneItem = page.getByTestId("feedback-item").filter({ hasText: modBody });
      await expect(doneItem).toBeVisible();
      await doneItem.getByTestId("feedback-reopen").click();
      await expect(page.getByTestId("feedback-item").filter({ hasText: modBody })).toHaveCount(0);

      await page.goto("/pl/admin/feedback");
      const again = page.getByTestId("feedback-item").filter({ hasText: modBody });
      await again.getByTestId("feedback-delete").click();
      await again.getByTestId("feedback-delete-confirm").click();
      await expect(page.getByTestId("feedback-item").filter({ hasText: modBody })).toHaveCount(0);

      expect(await sql(`select 1 from public.feedback where id = '${feedbackId}'`)).toEqual([]);
      const audit = await sql<{ action: string }>(
        `select action from public.admin_audit_log where actor_id = '${mod.id}' and action like 'feedback.%' order by id`,
      );
      expect(audit.map((a) => a.action)).toEqual(["feedback.done", "feedback.reopen", "feedback.delete"]);
    });

    test.afterAll(async ({}, info) => {
      if (info.project.name !== "desktop") return;
      await sql(`delete from public.feedback where body = '${modBody}'`);
      await deleteTestUsers("fbmod");
    });
  });
});
