import { type Page, expect, test } from "@playwright/test";
import sharp from "sharp";
import { createTestUser, deleteTestUsers, managementAvailable, removeUserFiles, sql, type TestUser } from "../../../supabase/tests/helpers/management";

/** Karta „Zacznij tutaj” (do pominięcia) i szybkie dodanie drona, na telefonie i na prawdziwym Supabase. */
const TAG = "onb";

test.describe("onboarding (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  test.describe.configure({ mode: "serial" });
  test.beforeEach(({}, info) => test.skip(info.project.name !== "mobile", "flow runs once (mobile)"));

  let user: TestUser;
  test.beforeAll(async ({}, info) => {
    if (info.project.name === "mobile") user = await createTestUser(TAG);
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name !== "mobile") return;
    if (user) await removeUserFiles(user, "build-media");
    await deleteTestUsers(TAG);
  });

  async function login(page: Page) {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Hasło", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).toHaveURL(/\/pl$/, { timeout: 20_000 });
  }

  test("anonymous visitors do not see the start card", async ({ page }) => {
    await page.goto("/pl");
    await expect(page.getByTestId("section-news")).toBeVisible();
    await expect(page.getByTestId("start-card")).toHaveCount(0);
  });

  test("quick add: name, size and photo publish a drone and tick the step", async ({ page }) => {
    test.setTimeout(90_000);
    await login(page);
    await page.getByTestId("start-drone").click();
    await expect(page).toHaveURL(/\/pl\/builds\/quick$/);
    const form = page.getByTestId("quick-build");

    await form.getByRole("button", { name: "Dodaj drona" }).click();
    await expect(form.getByText("Wybierz rozmiar.", { exact: true })).toBeVisible();

    await form.getByLabel("Nazwa").fill("E2E szybki whoop");
    await form.getByLabel("Rozmiar").selectOption("whoop");
    const png = await sharp({ create: { width: 900, height: 600, channels: 3, background: "#c60" } }).png().toBuffer();
    await page.getByTestId("quick-photo").setInputFiles({ name: "dron.png", mimeType: "image/png", buffer: png });
    await form.getByRole("button", { name: "Dodaj drona" }).click();
    await expect(page).toHaveURL(/\/pl\/builds\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: "E2E szybki whoop" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Uzupełnij, kiedy chcesz" })).toBeVisible();

    const rows = await sql<{ category: string; video_system: string; published: boolean; photos: number }>(
      `select category, video_system, published_at is not null as published,
              (select count(*)::int from public.build_media m where m.build_id = b.id) as photos
         from public.builds b where author_id = '${user.id}'`,
    );
    expect(rows).toEqual([{ category: "whoop", video_system: "other", published: true, photos: 1 }]);

    await page.goto("/pl");
    await expect(page.getByTestId("start-drone")).toHaveAttribute("data-done", "true");
    await expect(page.getByTestId("start-hello")).toHaveAttribute("data-done", "false");
  });

  test("skipping hides the card for good, also after logging in elsewhere", async ({ page, browser }) => {
    test.setTimeout(90_000);
    await login(page);
    await page.getByTestId("start-card").getByRole("button", { name: "Pomiń" }).click();
    await expect(page.getByTestId("start-card")).toHaveCount(0);
    await expect
      .poll(async () => (await sql<{ d: string | null }>(`select raw_user_meta_data->>'onboarding_dismissed' as d from auth.users where id = '${user.id}'`))[0]?.d)
      .toBe("true");

    const other = await browser.newContext();
    const p2 = await other.newPage();
    await login(p2);
    await expect(p2.getByTestId("dashboard-greeting")).toContainText("Cześć");
    await p2.waitForLoadState("networkidle");
    await expect(p2.getByTestId("start-card")).toHaveCount(0);
    await other.close();
  });
});
