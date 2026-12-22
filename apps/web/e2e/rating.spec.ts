import { type Page, expect, test } from "@playwright/test";
import {
  createTestComponent,
  createTestUser,
  deleteTestComponents,
  deleteTestUsers,
  managementAvailable,
  sql,
  type TestUser,
} from "../../../supabase/tests/helpers/management";

/** Ocenianie na telefonie: gwiazdki są na pierwszym ekranie i działają od pierwszego dotknięcia. */
const TAG = "rate";
test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
// Wspólne konta: testy w jednym procesie, żeby sprzątanie po jednym nie usunęło kont drugiego.
test.describe.configure({ mode: "serial" });
test.beforeEach(({}, info) => test.skip(info.project.name !== "mobile", "touch flow runs once (mobile)"));

let author: TestUser;
let rater: TestUser;
let buildId = "";
let spotId = "";
let componentId = "";

test.beforeAll(async ({}, info) => {
  if (info.project.name !== "mobile") return;
  [author, rater] = await Promise.all([createTestUser(TAG), createTestUser(TAG)]);
  const [row] = await sql<{ b: string; s: string }>(`
    with b as (insert into public.builds (author_id, name, category, published_at) values ('${author.id}', 'E2E ocena', 'whoop', now()) returning id),
         s as (insert into public.spots (author_id, name, terrain, public_lat, public_lng) values ('${author.id}', 'E2E ocena', 'field', 52.1, 21.1) returning id)
    select b.id as b, s.id as s from b, s`);
  buildId = row!.b;
  spotId = row!.s;
  componentId = (await createTestComponent(TAG, { category: "motors", name: "Silnik" })).id;
});
test.afterAll(async ({}, info) => {
  if (info.project.name !== "mobile") return;
  await deleteTestComponents(TAG);
  await deleteTestUsers(TAG);
});

async function login(page: Page, user: TestUser) {
  await page.goto("/pl/auth/login");
  await page.getByLabel("E-mail").fill(user.email);
  await page.getByLabel("Hasło", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Zaloguj się" }).click();
  await expect(page).toHaveURL(/\/pl$/, { timeout: 20_000 });
}
const stored = async (table: string, column: string, id: string) =>
  (await sql<{ rating: number }>(`select rating from public.${table} where ${column} = '${id}' and user_id = '${rater.id}'`))[0]?.rating ?? null;

test("rate, change and remove by touch without scrolling", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, rater);
  for (const [path, table, column, id] of [
    [`/pl/builds/${buildId}`, "build_ratings", "build_id", buildId],
    [`/pl/spots/${spotId}`, "spot_ratings", "spot_id", spotId],
  ] as const) {
    await page.goto(path);
    const widget = page.getByTestId("rating-widget");
    await expect(widget).toContainText("Dotknij gwiazdki, aby ocenić");
    await expect(widget).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await widget.getByRole("button", { name: "4 na 5" }).tap();
    await expect(widget.getByRole("status")).toHaveText("Zapisano ocenę.", { timeout: 15_000 });
    await expect.poll(() => stored(table, column, id)).toBe(4);
    await expect(page.locator("header").getByText(/^4,0 \/ 5|^4\.0/).first()).toBeVisible({ timeout: 15_000 });
    await widget.getByRole("button", { name: "5 na 5" }).tap();
    await expect.poll(() => stored(table, column, id), { timeout: 15_000 }).toBe(5);
    await widget.getByRole("button", { name: "Usuń ocenę" }).tap();
    await expect.poll(() => stored(table, column, id), { timeout: 15_000 }).toBeNull();
    await expect(widget.locator("svg.fill-warning")).toHaveCount(0);
  }
});

test("component stars lead to the review form", async ({ page }) => {
  await login(page, rater);
  await page.goto(`/pl/components/${componentId}`);
  await page.getByTestId("component-rating-link").tap();
  const form = page.getByTestId("review-form");
  await expect(form).toBeInViewport();
  await form.getByRole("button", { name: "4 na 5" }).tap();
  await expect(form.getByRole("button", { name: "4 na 5" })).toHaveAttribute("aria-pressed", "true");
});

test("author sees why own build has no stars to tap", async ({ page }) => {
  await login(page, author);
  await page.goto(`/pl/builds/${buildId}`);
  await expect(page.getByTestId("rating-own-note")).toBeInViewport();
  await expect(page.getByTestId("rating-widget")).toHaveCount(0);
});
