import { type Browser, type Page, expect, test } from "@playwright/test";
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
 * Społeczność end-to-end na prawdziwym Supabase: dwóch użytkowników, post ze zdjęciem,
 * reakcja, komentarz i odpowiedź, obserwowanie, zapisane, zgłoszenie, powiadomienia, edycja, usunięcie.
 */
const TAG = "commui";
// Prawdziwy obraz PNG 64×48 (generowany sharpem) do kompresji w przeglądarce.
const pngPromise = sharp({ create: { width: 64, height: 48, channels: 3, background: { r: 30, g: 140, b: 255 } } })
  .png()
  .toBuffer();

test.describe("community (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  test.describe.configure({ mode: "serial" });

  let alice: TestUser;
  let bob: TestUser;
  const body = `E2E lot o świcie ${Date.now()} <script>alert(1)</script> https://example.com/trasa.`;

  test.beforeAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    alice = await createTestUser(TAG);
    bob = await createTestUser(TAG);
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    for (const u of [alice, bob]) if (u) await removeUserFiles(u, "post-media");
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

  async function as(browser: Browser, u: TestUser) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await login(page, u);
    return { page, close: () => context.close() };
  }

  const postCard = (page: Page) => page.getByTestId("post-card").filter({ hasText: "E2E lot o świcie" });

  test("author publishes a post with a photo", async ({ browser }) => {
    const { page, close } = await as(browser, alice);
    await page.goto("/pl/community");
    const composer = page.getByTestId("post-composer");
    await composer.getByLabel("Treść posta").fill(body);
    await composer.getByLabel("Kategoria").selectOption("flight");
    await page.getByTestId("post-media-input").setInputFiles({ name: "lot.png", mimeType: "image/png", buffer: await pngPromise });
    await composer.getByRole("button", { name: "Opublikuj" }).click();
    await expect(page.getByText("Opublikowano post.")).toBeVisible({ timeout: 30_000 });

    const card = postCard(page).first();
    await expect(card).toBeVisible();
    // Tekst użytkownika jest renderowany jako tekst (bez wykonania HTML); link http(s) jest bezpieczny.
    await expect(card.getByText("<script>alert(1)</script>", { exact: false })).toBeVisible();
    await expect(card.getByRole("link", { name: "https://example.com/trasa" })).toHaveAttribute("rel", /nofollow/);
    const img = card.locator("img[src*='/post-media/']");
    await expect(img).toHaveCount(1);
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    await expect(card.getByText("Lot / film")).toBeVisible();

    const files = await sql<{ name: string }>(
      `select name from storage.objects where bucket_id = 'post-media' and name like '${alice.id}/%'`,
    );
    // Małe zdjęcie (mniejsze niż miniatura 640 px): bez osobnej miniatury.
    expect(files).toHaveLength(1);
    expect(files[0]?.name).toMatch(/\.webp$/);
    await expect(img).not.toHaveAttribute("srcset", /.+/);

    // Strona główna: lista najnowszych postów pokazuje miniaturkę zdjęcia.
    const latest = page.getByTestId("latest-post").filter({ hasText: "E2E lot o świcie" }).first();
    await expect
      .poll(async () => {
        await page.goto("/pl");
        return latest.isVisible();
      }, { timeout: 90_000, intervals: [2_000, 5_000, 10_000] })
      .toBe(true);
    const thumb = latest.getByTestId("latest-post-thumb");
    await expect(thumb).toHaveAttribute("src", new RegExp(`/post-media/${alice.id}/`));
    await expect.poll(() => thumb.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    await close();
  });

  test("another user reacts, saves, comments, reports and follows", async ({ browser }) => {
    const { page, close } = await as(browser, bob);
    await page.goto("/pl/community");
    const card = postCard(page).first();
    await card.getByTestId("reaction-button").click();
    await expect(card.getByTestId("reaction-count")).toHaveText("1");
    await card.getByTestId("bookmark-button").click();
    await expect(card.getByTestId("bookmark-button")).toHaveAttribute("aria-pressed", "true");

    await card.getByRole("link", { name: /komentarz/ }).click();
    await expect(page).toHaveURL(/\/pl\/community\/post\//);
    await page.getByTestId("comment-form").getByRole("textbox").fill("Świetny lot!");
    await page.getByTestId("comment-form").getByRole("button", { name: "Wyślij" }).click();
    await expect(page.getByTestId("comment").filter({ hasText: "Świetny lot!" })).toBeVisible();

    await page.getByRole("button", { name: "Więcej opcji" }).click();
    await page.getByRole("menuitem", { name: "Zgłoś" }).click();
    const dialog = page.getByTestId("report-dialog");
    await dialog.getByLabel("Spam lub reklama").check();
    await dialog.getByRole("button", { name: "Wyślij zgłoszenie" }).click();
    await expect(dialog.getByText("zgłoszenie zostało wysłane")).toBeVisible();
    await dialog.getByRole("button", { name: "Anuluj" }).click();

    await page.goto(`/pl/u/${alice.username}`);
    await page.getByTestId("follow-button").click();
    await expect(page.getByTestId("follow-button")).toHaveText(/Przestań obserwować/);
    await expect(page.getByTestId("followers-link")).toContainText("1");

    await page.goto("/pl/community/saved");
    await expect(postCard(page)).toHaveCount(1);
    await page.goto("/pl/community?tab=following");
    await expect(postCard(page)).toHaveCount(1);
    await close();
  });

  test("author gets notifications, replies, edits and filters", async ({ browser }) => {
    const { page, close } = await as(browser, alice);
    await page.goto("/pl/community");
    await expect(page.getByTestId("notification-bell").getByTestId("notification-count").first()).toHaveText("3");
    await page.goto("/pl/community/notifications");
    const list = page.getByTestId("notification-list");
    await expect(list.getByRole("listitem")).toHaveCount(3);
    await expect(list.getByText(/skomentował\(a\) Twój post/)).toBeVisible();
    await expect(list.getByText(/zaczyna Cię obserwować/)).toBeVisible();
    await page.getByRole("button", { name: "Oznacz wszystkie jako przeczytane" }).click();
    await expect(page.getByText("Brak nowych")).toBeVisible();

    await list.getByText(/skomentował\(a\) Twój post/).click();
    const comment = page.getByTestId("comment").filter({ hasText: "Świetny lot!" });
    await comment.getByRole("button", { name: "Odpowiedz" }).click();
    await page.getByTestId("reply-form").getByRole("textbox").fill("Dzięki!");
    await page.getByTestId("reply-form").getByRole("button", { name: "Wyślij" }).click();
    await expect(page.getByTestId("comment").filter({ hasText: "Dzięki!" })).toBeVisible();

    await page.getByRole("button", { name: "Więcej opcji" }).click();
    await page.getByRole("menuitem", { name: "Edytuj" }).click();
    await page.getByRole("textbox", { name: "Treść posta" }).fill(`${body} (edycja)`);
    await page.getByRole("button", { name: "Zapisz zmiany" }).click();
    await expect(page.getByText("(edycja)")).toBeVisible();
    await expect(page.getByText("edytowano")).toBeVisible();

    await page.goto("/pl/community?cat=flight");
    await expect(postCard(page)).toHaveCount(1);
    await page.goto("/pl/community?cat=question");
    await expect(postCard(page)).toHaveCount(0);
    await page.goto(`/pl/community/users?q=${alice.username.slice(0, 10)}`);
    await expect(page.getByTestId("user-results").getByText(`@${alice.username}`)).toBeVisible();
    await close();
  });

  test("reply notifies the commenter; author deletes the post with its files", async ({ browser }) => {
    const b = await as(browser, bob);
    await b.page.goto("/pl/community/notifications");
    await expect(b.page.getByText(/odpowiedział\(a\) na Twój komentarz/)).toBeVisible();
    await b.close();

    const { page, close } = await as(browser, alice);
    await page.goto("/pl/community");
    page.once("dialog", (d) => d.accept());
    const card = postCard(page).first();
    await card.getByRole("button", { name: "Więcej opcji" }).click();
    await card.getByRole("menuitem", { name: "Usuń" }).click();
    await expect(postCard(page)).toHaveCount(0);
    await expect
      .poll(async () => (await sql(`select 1 from storage.objects where bucket_id = 'post-media' and name like '${alice.id}/%'`)).length)
      .toBe(0);
    await close();
  });
});
