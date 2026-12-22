import { type Browser, type Page, expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { Secret, TOTP } from "otpauth";
import sharp from "sharp";
import {
  createTestUser,
  deleteTestUsers,
  managementAvailable,
  removeUserFiles,
  sql,
  type TestUser,
} from "../../../supabase/tests/helpers/management";

/**
 * Panel admina end-to-end na prawdziwym Supabase:
 *  - dostęp: anonim → logowanie, zwykły użytkownik → 404, moderator → wymóg MFA, sekcje ownera → 404,
 *  - zgłoszenie: ukrycie treści i zamknięcie zgłoszenia (audit log),
 *  - usunięcie posta ze zdjęciem (plik znika ze Storage) i komentarza (powiadomienie autora),
 *  - blokada i odblokowanie konta, wyczyszczenie profilu, ochrona konta ownera,
 *  - aktualność dodana w panelu pojawia się na dashboardzie.
 * Sekcje tylko dla ownera (komponenty, kategorie, audit log) testuje pgTAP: konto ownera jest jedno (produkcyjne).
 */
const TAG = "adm";

async function one<T>(query: string): Promise<T> {
  const [row] = await sql<T>(query);
  if (!row) throw new Error(`no rows: ${query}`);
  return row;
}

const jpgPromise = sharp({ create: { width: 64, height: 48, channels: 3, background: { r: 200, g: 60, b: 60 } } })
  .jpeg()
  .toBuffer();

test.describe("admin panel (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  test.describe.configure({ mode: "serial" });

  let mod: TestUser;
  let alice: TestUser;
  let bob: TestUser;
  let totpSecret = "";
  const code = () => new TOTP({ secret: Secret.fromBase32(totpSecret), digits: 6, period: 30 }).generate();
  const stamp = Date.now();
  const reportedText = `E2E zgłoszony post ${stamp}`;
  const photoText = `E2E post ze zdjęciem ${stamp}`;
  const commentText = `E2E spamowy komentarz ${stamp}`;
  const newsTitle = `E2E aktualność ${stamp}`;
  let reportedPostId = "";
  let photoPostId = "";
  let photoPath = "";

  test.beforeAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    mod = await createTestUser(TAG);
    alice = await createTestUser(TAG);
    bob = await createTestUser(TAG);
    await sql(`insert into public.user_roles (user_id, role) values ('${mod.id}', 'moderator')`);
    await sql(`update public.profiles set bio = 'Obraźliwy opis E2E', display_name = 'Zła nazwa' where id = '${alice.id}'`);

    // Post alice (zgłoszony przez boba) i komentarz boba pod nim.
    const post = await one<{ id: string }>(
      `insert into public.posts (author_id, category, body, published_at) values ('${alice.id}', 'flight', '${reportedText}', now()) returning id`,
    );
    reportedPostId = post.id;
    await sql(`insert into public.comments (post_id, author_id, body) values ('${reportedPostId}', '${bob.id}', '${commentText}')`);
    await sql(`insert into public.reports (reporter_id, target_type, post_id, reason, details) values ('${bob.id}', 'post', '${reportedPostId}', 'spam', 'reklama E2E')`);

    // Post alice ze zdjęciem: wysyłka przez Storage API jej sesją (jak w aplikacji), potem publikacja.
    const client = createClient(process.env.SUPABASE_TEST_URL!, process.env.SUPABASE_TEST_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: authError } = await client.auth.signInWithPassword({ email: alice.email, password: alice.password });
    if (authError) throw authError;
    const draft = await client.from("posts").insert({ category: "flight", body: photoText }).select("id").single();
    if (draft.error) throw draft.error;
    photoPostId = draft.data.id;
    photoPath = `${alice.id}/${photoPostId}/a.jpg`;
    const up = await client.storage.from("post-media").upload(photoPath, await jpgPromise, { contentType: "image/jpeg" });
    if (up.error) throw up.error;
    const media = await client.from("post_media").insert({ post_id: photoPostId, kind: "image", path: photoPath, position: 0 });
    if (media.error) throw media.error;
    const pub = await client.from("posts").update({ published_at: new Date().toISOString() }).eq("id", photoPostId);
    if (pub.error) throw pub.error;
    await client.auth.signOut();
  });

  test.afterAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    if (alice) await removeUserFiles(alice, "post-media");
    await sql(`delete from public.news_items where title like 'E2E aktualność %'`);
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

  /** Logowanie moderatora z włączonym MFA: hasło, potem kod TOTP (kod może być już zużyty: ponawiamy). */
  async function loginMod(page: Page) {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(mod.email);
    await page.getByLabel("Hasło", { exact: true }).fill(mod.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).toHaveURL(/\/auth\/mfa/);
    for (let i = 0; i < 4; i++) {
      await page.getByLabel("Kod z aplikacji uwierzytelniającej").fill(code());
      await page.getByRole("button", { name: "Potwierdź" }).click();
      if (await page.waitForURL((u) => !u.pathname.includes("/auth/mfa"), { timeout: 8_000 }).then(() => true).catch(() => false)) return;
    }
    throw new Error("MFA login failed");
  }

  async function as(browser: Browser, u: TestUser) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await login(page, u);
    return { page, close: () => context.close() };
  }

  test("only staff can open the panel; anonymous users are sent to login", async ({ page, browser }) => {
    await page.goto("/pl/admin");
    await expect(page).toHaveURL(/\/auth\/login\?next=%2Fadmin/);

    const s = await as(browser, alice);
    const res = await s.page.goto("/pl/admin/reports");
    expect(res?.status()).toBe(404);
    await s.page.goto("/pl");
    await expect(s.page.getByRole("link", { name: "Panel admina" })).toHaveCount(0);
    await s.close();
  });

  test("moderator must confirm MFA; owner-only sections stay closed", async ({ page }) => {
    await login(page, mod);
    await page.goto("/pl/admin");
    await expect(page.getByTestId("admin-mfa-required")).toBeVisible();
    await expect(page.getByTestId("admin-stats")).toHaveCount(0);

    await page.goto("/pl/settings/security");
    await page.getByRole("button", { name: "Włącz MFA" }).click();
    totpSecret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
    await page.getByLabel("Kod z aplikacji").fill(code());
    await page.getByRole("button", { name: "Potwierdź i włącz" }).click();
    await expect(page.getByText("MFA zostało włączone.")).toBeVisible();

    await page.goto("/pl/admin");
    await expect(page.getByTestId("admin-role")).toHaveText("Moderator");
    await expect(page.getByTestId("admin-stats")).toBeVisible();
    expect(Number(await page.getByTestId("stat-openReports").textContent())).toBeGreaterThanOrEqual(1);
    const nav = page.getByRole("navigation", { name: "Sekcje panelu" });
    await expect(nav.getByRole("link", { name: "Zgłoszenia" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Komponenty" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Audit log" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Odwiedziny" })).toHaveCount(0);
    for (const path of ["/pl/admin/visits", "/pl/admin/audit", "/pl/admin/components", "/pl/admin/categories"]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(404);
    }
  });

  test("moderator hides reported content and closes the report", async ({ page }) => {
    await loginMod(page);
    await page.goto("/pl/admin/reports");
    const item = page.getByTestId("report-item").filter({ hasText: reportedText });
    await expect(item).toBeVisible();
    await expect(item).toContainText("Spam lub reklama");
    await expect(item).toContainText("reklama E2E");

    await item.getByTestId("mod-hide").click();
    await item.getByTestId("mod-hide-form").getByRole("textbox").fill("Reklama bez zgody");
    await item.getByRole("button", { name: "Ukryj treść" }).click();
    await expect(item.getByText("Treść ukryta")).toBeVisible();

    await item.getByLabel("Notatka (opcjonalnie)").fill("Post ukryty");
    await item.getByTestId("report-resolve").click();
    await expect(page.getByTestId("report-item").filter({ hasText: reportedText })).toHaveCount(0);

    await page.goto("/pl/admin/reports?status=resolved");
    await expect(page.getByTestId("report-item").filter({ hasText: reportedText })).toContainText("Post ukryty");

    const post = await one<{ hidden_at: string | null; hidden_reason: string | null }>(
      `select hidden_at, hidden_reason from public.posts where id = '${reportedPostId}'`,
    );
    expect(post.hidden_at).not.toBeNull();
    expect(post.hidden_reason).toBe("Reklama bez zgody");
    const audit = await sql<{ action: string }>(
      `select action from public.admin_audit_log where actor_id = '${mod.id}' and action in ('post.hide', 'report.resolved') order by id`,
    );
    expect(audit.map((a) => a.action)).toEqual(["post.hide", "report.resolved"]);

    // Ukryty post znika z publicznego widoku.
    const anon = await page.context().browser()!.newContext();
    const anonPage = await anon.newPage();
    const res = await anonPage.goto(`/pl/community/post/${reportedPostId}`);
    expect(res?.status()).toBe(404);
    await anon.close();
  });

  test("moderator deletes a comment and a post with its photo; authors are notified", async ({ page, browser }) => {
    await loginMod(page);
    await page.goto(`/pl/admin/content?type=comment&q=${encodeURIComponent(commentText)}`);
    const comment = page.getByTestId("content-item").filter({ hasText: commentText });
    await expect(comment).toHaveCount(1);
    await comment.getByTestId("mod-delete").click();
    await comment.getByTestId("mod-delete-form").getByRole("textbox").fill("Spam");
    await comment.getByRole("button", { name: "Usuń trwale" }).click();
    await expect(page.getByTestId("content-item").filter({ hasText: commentText })).toHaveCount(0);

    await page.goto(`/pl/admin/content?type=post&q=${encodeURIComponent(photoText)}`);
    const post = page.getByTestId("content-item").filter({ hasText: photoText });
    await post.getByTestId("mod-delete").click();
    await post.getByTestId("mod-delete-form").getByRole("textbox").fill("Treść niezgodna z zasadami");
    await post.getByRole("button", { name: "Usuń trwale" }).click();
    await expect(page.getByTestId("content-item").filter({ hasText: photoText })).toHaveCount(0);

    expect(await sql(`select 1 from public.posts where id = '${photoPostId}'`)).toHaveLength(0);
    expect(await sql(`select 1 from storage.objects where bucket_id = 'post-media' and name = '${photoPath}'`)).toHaveLength(0);
    const audit = await one<{ old_body: string; reason: string }>(
      `select old_data ->> 'body' as old_body, new_data ->> 'reason' as reason from public.admin_audit_log
       where action = 'post.delete' and target_id = '${photoPostId}'`,
    );
    expect(audit).toEqual({ old_body: photoText, reason: "Treść niezgodna z zasadami" });

    const s = await as(browser, bob);
    await s.page.goto("/pl/community/notifications");
    await expect(s.page.getByTestId("notification-list")).toContainText("Moderacja usunęła Twój komentarz");
    await s.close();
  });

  test("moderator bans, unbans and clears a profile; the owner account is protected", async ({ page, browser }) => {
    await loginMod(page);
    await page.goto(`/pl/admin/users?q=${bob.username}`);
    const row = page.getByTestId(`user-row-${bob.username}`);
    await row.getByTestId("user-ban").click();
    await row.getByTestId("user-ban-form").getByLabel(/Powód blokady/).fill("Spam w komentarzach");
    await row.getByLabel("Czas").selectOption("7");
    await row.getByRole("button", { name: "Zablokuj konto" }).click();
    await expect(row.getByTestId("user-banned")).toContainText("Zablokowany do");
    const ban = await one<{ reason: string; days: number }>(
      `select reason, round(extract(epoch from (expires_at - banned_at)) / 86400)::int as days from public.account_bans where user_id = '${bob.id}'`,
    );
    expect(ban).toEqual({ reason: "Spam w komentarzach", days: 7 });

    // Zablokowany użytkownik nie może pisać (RLS), nawet jeśli interfejs jest otwarty.
    const s = await as(browser, bob);
    await s.page.goto("/pl/settings/profile");
    await expect(s.page.getByText("Konto jest zablokowane")).toBeVisible();
    await s.close();

    await row.getByTestId("user-unban").click();
    await expect(row.getByTestId("user-banned")).toHaveCount(0);
    expect(await sql(`select 1 from public.account_bans where user_id = '${bob.id}'`)).toHaveLength(0);

    await page.goto(`/pl/admin/users?q=${alice.username}`);
    const aliceRow = page.getByTestId(`user-row-${alice.username}`);
    await aliceRow.getByTestId("user-reset").click();
    await aliceRow.getByTestId("user-reset-form").getByRole("textbox").fill("Obraźliwy opis");
    await aliceRow.getByRole("button", { name: "Potwierdź" }).click();
    await expect.poll(async () => (await one<{ bio: string | null }>(`select bio from public.profiles where id = '${alice.id}'`)).bio).toBeNull();

    // Moderator nie ma przycisków dla staff (w tym ownera); baza i tak by odmówiła.
    await page.goto("/pl/admin/users?filter=staff");
    await expect(page.getByTestId("users-list")).toContainText("Konto chronione");
    await expect(page.getByTestId("users-list").getByTestId("user-ban")).toHaveCount(0);
    await expect(page.getByTestId("users-list").getByTestId("user-promote")).toHaveCount(0);
  });

  test("news added in the panel appears on the dashboard", async ({ page }) => {
    await loginMod(page);
    await page.goto("/pl/admin/news");
    const form = page.getByTestId("news-form");
    await form.getByLabel("Tytuł").fill(newsTitle);
    await form.getByLabel("Treść").fill("Zmiany w panelu: test end-to-end.");
    await form.getByLabel("Link (opcjonalnie)").fill("javascript:alert(1)");
    await form.getByTestId("news-save").click();
    await expect(form.getByText("Podaj adres zaczynający się od https://.")).toBeVisible();
    await form.getByLabel("Link (opcjonalnie)").fill("https://example.com/e2e");
    await form.getByTestId("news-save").click();
    await expect(page.getByTestId("news-item").filter({ hasText: newsTitle })).toBeVisible();

    await page.goto("/pl");
    const entry = page.getByTestId("section-news").getByTestId("news-entry").filter({ hasText: newsTitle });
    // Strona główna jest ISR: równoległe testy mogą akurat regenerować starszą wersję — odświeżamy do skutku.
    await expect(async () => {
      await page.reload();
      await expect(entry).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await expect(entry.getByRole("link", { name: "Więcej" })).toHaveAttribute("href", "https://example.com/e2e");
    await expect(page.getByTestId("section-featuredGuides").getByTestId("featured-guide").first()).toBeVisible();

    const created = await one<{ author_id: string }>(`select author_id from public.news_items where title = '${newsTitle}'`);
    expect(created.author_id).toBe(mod.id);
  });
});
