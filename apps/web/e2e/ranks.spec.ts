import { type Page, expect, test } from "@playwright/test";
import { createTestUser, deleteTestUsers, managementAvailable, sql, type TestUser } from "../../../supabase/tests/helpers/management";

/** Rangi: strona z zasadami, odznaka przy nicku, postęp na profilu i powiadomienie o awansie. */
test("guest sees the ranks and the rules", async ({ page }) => {
  await page.goto("/pl/ranks");
  await expect(page.getByRole("heading", { level: 1, name: "Rangi" })).toBeVisible();
  await expect(page.getByTestId("rank-list").getByRole("listitem")).toHaveCount(10);
  await expect(page.getByText("Za zasięg, wysokość czy liczbę lotów punktów nie ma")).toBeVisible();
});

test.describe("ranks (Supabase)", () => {
  const TAG = "rnke";
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  test.beforeEach(({}, info) => test.skip(info.project.name !== "mobile", "flow runs once (mobile)"));
  let user: TestUser;
  test.beforeAll(async ({}, info) => {
    if (info.project.name === "mobile") user = await createTestUser(TAG);
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name === "mobile") await deleteTestUsers(TAG);
  });

  async function login(page: Page) {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Hasło", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).toHaveURL(/\/pl$/, { timeout: 20_000 });
  }

  test("activity promotes: profile, post and notification", async ({ page }) => {
    test.setTimeout(90_000);
    await login(page);
    await page.goto(`/pl/u/${user.username}`);
    await expect(page.getByTestId("profile-rank")).toHaveText("Rekrut");
    await expect(page.getByTestId("rank-progress")).toContainText("Następna ranga: Szeregowy pilot. Brakuje 20 punktów.");

    const [post] = await sql<{ id: string }>(`
      insert into public.builds (author_id, name, category, published_at) values ('${user.id}', 'E2E ranga', 'whoop', now());
      insert into public.posts (author_id, body, published_at) values ('${user.id}', 'E2E ranga', now()) returning id;`);
    await page.goto(`/pl/u/${user.username}`);
    await expect(page.getByTestId("profile-rank")).toHaveText("Szeregowy pilot");
    await expect(page.getByTestId("rank-progress")).toContainText("20 punktów");

    await page.goto(`/pl/community/post/${post!.id}`);
    await expect(page.getByTestId("post-card").getByTestId("rank-badge")).toHaveAttribute("data-rank", "airman");

    await page.goto("/pl/community/notifications");
    await page.getByTestId("notification-list").getByText("Awans! Twoja nowa ranga: Szeregowy pilot").click();
    await expect(page).toHaveURL(/\/pl\/ranks$/);
    await expect(page.getByTestId("rank-progress")).toHaveAttribute("data-points", "20");
  });
});
