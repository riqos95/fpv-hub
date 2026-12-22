import { type Browser, type Page, expect, test } from "@playwright/test";
import { createTestUser, deleteTestUsers, managementAvailable, sql, type TestUser } from "../../../supabase/tests/helpers/management";

/** Oznaczenia @nick: podpowiedzi, link do profilu i powiadomienie oznaczonej osoby. */
const TAG = "ment";
test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
test.describe.configure({ mode: "serial" });
test.beforeEach(({}, info) => test.skip(info.project.name !== "mobile", "flow runs once (mobile)"));

let writer: TestUser;
let friend: TestUser;
let postId = "";

test.beforeAll(async ({}, info) => {
  if (info.project.name !== "mobile") return;
  await deleteTestUsers(TAG);
  [writer, friend] = await Promise.all([createTestUser(TAG), createTestUser(TAG)]);
});
test.afterAll(async ({}, info) => {
  if (info.project.name === "mobile") await deleteTestUsers(TAG);
});

async function as(browser: Browser, user: TestUser) {
  const context = await browser.newContext(test.info().project.use);
  const page: Page = await context.newPage();
  await page.goto("/pl/auth/login");
  await page.getByLabel("E-mail").fill(user.email);
  await page.getByLabel("Hasło", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page).toHaveURL(/\/pl$/, { timeout: 20_000 });
  return { page, close: () => context.close() };
}

test("suggests people after @ and links them after publishing", async ({ browser }) => {
  test.setTimeout(90_000);
  const { page, close } = await as(browser, writer);
  await page.goto("/pl/community");
  const box = page.getByTestId("post-composer").getByRole("textbox");
  await box.tap();
  await box.pressSequentially("Lot z @");
  const list = page.getByTestId("mention-list");
  await expect(list.getByRole("option").first()).toBeVisible();
  await box.pressSequentially(friend.username.slice(0, -1));
  await list.getByRole("option", { name: friend.username }).tap();
  await expect(box).toHaveValue(`Lot z @${friend.username} `);
  await expect(box).toBeFocused();
  await expect(list).toHaveCount(0);
  await box.pressSequentially("i @nie_ma_takiej_osoby");
  await page.getByTestId("post-composer").getByRole("button", { name: "Opublikuj" }).tap();

  const card = page.getByTestId("post-card").filter({ hasText: friend.username }).first();
  await expect(card.getByTestId("mention")).toHaveText([`@${friend.username}`], { timeout: 20_000 });
  postId = (await sql<{ id: string }>(`select id from public.posts where author_id = '${writer.id}'`))[0]!.id;

  // Komentarz: wybór klawiaturą.
  await page.goto(`/pl/community/post/${postId}`);
  const comment = page.getByTestId("comment-form").getByRole("textbox");
  await comment.pressSequentially(`Hej @${friend.username.slice(0, -1)}`);
  await expect(page.getByTestId("mention-list").getByRole("option", { name: friend.username })).toHaveAttribute("aria-selected", "true");
  await comment.press("Enter");
  await expect(comment).toHaveValue(`Hej @${friend.username} `);
  await page.getByTestId("comment-form").getByRole("button", { name: "Wyślij" }).tap();
  const link = page.getByTestId("comment-list").getByTestId("mention");
  await expect(link).toHaveText(`@${friend.username}`, { timeout: 15_000 });
  await link.tap();
  await expect(page).toHaveURL(new RegExp(`/pl/u/${friend.username}$`), { timeout: 15_000 });
  await close();
});

test("mentioned person gets notifications that open the post", async ({ browser }) => {
  const { page, close } = await as(browser, friend);
  await page.goto("/pl/community/notifications");
  const items = page.getByTestId("notification-list").getByRole("listitem");
  await expect(items).toHaveCount(2);
  await expect(items.filter({ hasText: "oznaczył(a) Cię w komentarzu" })).toHaveCount(1);
  await items.filter({ hasText: "oznaczył(a) Cię w poście" }).getByRole("link").tap();
  await expect(page).toHaveURL(new RegExp(`/pl/community/post/${postId}$`), { timeout: 15_000 });
  await close();
});
