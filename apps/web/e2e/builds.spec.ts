import { type Browser, type Page, expect, test } from "@playwright/test";
import sharp from "sharp";
import {
  createTestComponent,
  createTestUser,
  deleteTestComponents,
  deleteTestUsers,
  managementAvailable,
  removeUserFiles,
  sql,
  type TestUser,
} from "../../../supabase/tests/helpers/management";

/**
 * Buildy i baza komponentów end-to-end na prawdziwym Supabase: tworzenie buildu (część z bazy + własna,
 * zdjęcie), filtry, ocena i komentarz innego użytkownika, zapis, kopia, porównanie, opinia o komponencie,
 * usunięcie buildu wraz z plikami.
 */
const TAG = "bldui";
/** Pierwszy wiersz zapytania (test się wywraca, jeśli go brak). */
async function one<T>(query: string): Promise<T> {
  const [row] = await sql<T>(query);
  if (!row) throw new Error(`no rows: ${query}`);
  return row;
}

// Duże zdjęcie (większe niż miniatura 640 px), żeby przy wysyłce powstała też miniatura.
const pngPromise = sharp({ create: { width: 1600, height: 1000, channels: 3, background: { r: 255, g: 120, b: 30 } } })
  .png()
  .toBuffer();

test.describe("builds & components (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  test.describe.configure({ mode: "serial" });

  let alice: TestUser;
  let bob: TestUser;
  let buildId = "";
  const name = `E2E freestyle ${Date.now()}`;
  // Część testowa z ceną (prawdziwy katalog nie ma cen i nie jest zmieniany przez testy).
  let frame: { id: string; name: string };

  test.beforeAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    // Resztki po przerwanym przebiegu (np. część testowa w katalogu) psułyby ten przebieg.
    await deleteTestUsers(TAG);
    alice = await createTestUser(TAG);
    bob = await createTestUser(TAG);
    await deleteTestComponents(TAG);
    frame = await createTestComponent(TAG, { category: "frames", name: "rama freestyle 5", pricePln: 249.9, specs: { wheelbase_mm: 225, weight_g: 120 } });
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    for (const u of [alice, bob]) if (u) await removeUserFiles(u, "build-media");
    await deleteTestUsers(TAG);
    await deleteTestComponents(TAG);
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

  test("catalog lists real components with a source link and filters", async ({ page }) => {
    await page.goto("/pl/components");
    await expect(page.getByTestId("catalog-disclaimer")).toBeVisible();
    await expect(page.getByTestId("component-card").first()).toBeVisible();
    await page.getByTestId("category-pills").getByRole("link", { name: "Ramy" }).click();
    await expect(page).toHaveURL(/category=frames/);
    const cards = page.getByTestId("component-card");
    await expect(cards.first()).toBeVisible();
    for (const text of await cards.allInnerTexts()) expect(text).toContain("Ramy");

    await page.getByLabel("Szukaj po nazwie lub producencie").fill("Source One");
    await page.getByRole("button", { name: "Filtruj" }).click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first().getByTestId("demo-badge")).toHaveCount(0);
    // Bez zdjęcia: ilustracja typu części i kluczowy parametr (rozmiar śmigieł).
    await expect(cards.first().getByTestId("part-art")).toHaveAttribute("data-kind", "frames");
    await expect(cards.first().getByTestId("part-key-spec")).toHaveText('5"');
    await expect(cards.first()).toContainText("Zweryfikowane");
    await cards.first().getByRole("link").first().click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Source One V5/);
    await expect(page.getByTestId("component-specs")).toContainText("226 mm");
    await expect(page.getByTestId("component-source")).toHaveAttribute("href", /^https:\/\//);
    await expect(page.getByTestId("component-source")).toHaveAttribute("rel", /noopener/);
    await expect(page.getByTestId("component-demo-note")).toHaveCount(0);
  });

  test("author creates a build with a catalog part, a custom part and a photo", async ({ browser }) => {
    const { page, close } = await as(browser, alice);
    await page.goto("/pl/builds/new");
    const editor = page.getByTestId("build-editor");
    await editor.getByLabel("Nazwa").fill(name);
    await editor.getByLabel("Rozmiar").selectOption("5inch");
    await editor.getByLabel("Masa gotowa do lotu (g)").fill("650");
    await editor.getByLabel("Opis i przeznaczenie").fill("Build testowy <b>bez HTML</b>.");

    // Wiersz 1 (rama): część z bazy przez wyszukiwarkę.
    const rows = page.getByTestId("editor-part");
    await rows.nth(0).getByTestId("part-search").fill(frame.name);
    await rows.nth(0).getByTestId("picker-option").first().click();
    await expect(rows.nth(0).getByTestId("part-selected")).toContainText(frame.name);
    // Wiersz 2 (FC): część spoza bazy z ceną — wymaga producenta i trafia do bazy części.
    await rows.nth(1).getByTestId("part-search").fill("Mój FC testowy");
    await expect(rows.nth(1).getByText("Brak w bazie: po zapisaniu buildu ta część zostanie dodana do bazy części.")).toBeVisible();
    await rows.nth(1).getByTestId("part-price").fill("150");
    await page.getByTestId("build-save").click();
    await expect(rows.nth(1).getByText("Podaj producenta części.")).toBeVisible();
    await rows.nth(1).getByTestId("part-manufacturer").fill("Testmaker");
    await expect(page.getByTestId("editor-estimate")).toContainText("zł");

    await page.getByTestId("build-images-input").setInputFiles({ name: "dron.png", mimeType: "image/png", buffer: await pngPromise });
    await expect(page.getByTestId("build-publish")).toBeChecked();
    await page.getByTestId("build-save").click();
    await expect(page).toHaveURL(/\/pl\/builds\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    buildId = page.url().split("/").pop()!;

    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    const parts = page.getByTestId("build-parts");
    await expect(parts).toContainText(frame.name);
    await expect(parts).toContainText("Mój FC testowy");
    await expect(parts).not.toContainText("spoza bazy");
    // Część z buildu jest teraz w bazie części: publiczna, niezweryfikowana, autor = alice.
    const added = await one<{ id: string; manufacturer: string; status: string; from_build: boolean; verified: boolean; created_by: string; slug: string }>(
      `select c.id, c.manufacturer, c.status, c.from_build, c.verified, c.created_by, cc.slug
         from build_components bc join components c on c.id = bc.component_id join component_categories cc on cc.id = c.category_id
        where bc.build_id = '${buildId}' and c.name = 'Mój FC testowy'`,
    );
    expect(added).toMatchObject({ manufacturer: "Testmaker", status: "approved", from_build: true, verified: false, created_by: alice.id, slug: "flight-controllers" });
    await expect(page.getByText("Build testowy <b>bez HTML</b>.")).toBeVisible();
    await expect(page.getByTestId("build-cost")).toContainText("zł");
    const img = page.getByTestId("build-gallery").locator("img");
    await expect(img).toHaveCount(1);
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);


    const row = await one<{ est_cost_pln: string; parts: number; media: number; path: string; thumb_path: string | null }>(
      `select b.est_cost_pln::text, (select count(*)::int from build_components where build_id = b.id) as parts,
              (select count(*)::int from build_media where build_id = b.id) as media,
              (select path from build_media where build_id = b.id limit 1) as path,
              (select thumb_path from build_media where build_id = b.id limit 1) as thumb_path
         from builds b where b.id = '${buildId}'`,
    );
    expect(row.parts).toBe(2);
    expect(row.media).toBe(1);
    expect(row.path).toMatch(new RegExp(`^${alice.id}/${buildId}/.+\\.(webp|jpg)$`));
    // Miniatura 640 px zapisana obok oryginału; karta na liście buildów pobiera miniaturę.
    expect(row.thumb_path).toMatch(new RegExp(`^${alice.id}/${buildId}/.+-t\\.(webp|jpg)$`));
    const files = await sql<{ name: string; size: number }>(
      `select name, (metadata->>'size')::int as size from storage.objects where bucket_id = 'build-media' and name like '${alice.id}/${buildId}/%'`,
    );
    expect(files).toHaveLength(2);
    const thumbFile = files.find((f) => f.name === row.thumb_path);
    const fullFile = files.find((f) => f.name === row.path);
    expect(thumbFile!.size).toBeLessThan(fullFile!.size);
    await page.goto(`/pl/builds?sort=new`);
    const cardImg = page.locator("#main").getByTestId("build-card").filter({ hasText: name }).locator("img");
    await expect(cardImg).toHaveAttribute("src", new RegExp(`${row.thumb_path}$`));
    await expect.poll(() => cardImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(640);
    await page.goto(`/pl/builds/${buildId}`);
    // Rama z bazy (cena katalogowa) + 150 zł za własny FC.
    expect(Number(row.est_cost_pln)).toBeCloseTo(249.9 + 150, 2);
    await close();
  });

  test("filters find the build; price filter excludes it", async ({ page }) => {
    await page.goto("/pl/builds?category=5inch&sort=new");
    await expect(page.locator("#main").getByTestId("build-card").filter({ hasText: name })).toBeVisible();
    await page.goto("/pl/builds?category=whoop");
    await expect(page.locator("#main").getByTestId("build-card").filter({ hasText: name })).toHaveCount(0);
    await page.goto("/pl/builds?category=5inch&max=10");
    await expect(page.locator("#main").getByTestId("build-card").filter({ hasText: name })).toHaveCount(0);
  });

  test("another user rates, comments, saves and copies the build", async ({ browser }) => {
    test.setTimeout(60_000);
    const { page, close } = await as(browser, bob);
    await page.goto(`/pl/builds/${buildId}`);
    // Strona główna (ISR) odświeża się po ocenie i pokazuje build z miniaturką. Lista jest wg ocen, więc druga piątka
    // (wpisana w bazie) stawia go nad buildami prawdziwych użytkowników, które mają po jednej ocenie.
    const extra = `build_id = '${buildId}' and user_id = '${alice.id}'`;
    await sql(`insert into public.build_ratings (build_id, user_id, rating) values ('${buildId}', '${alice.id}', 5)`);
    await page.getByTestId("rating-widget").getByRole("button", { name: "5 na 5" }).click();
    await expect(page.getByText("5,0 / 5 (2)").first()).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(async () => {
        await page.goto("/pl");
        return page.getByTestId("popular-build").filter({ hasText: name }).locator("img").count();
      }, { timeout: 15_000 })
      .toBe(1);
    await sql(`delete from public.build_ratings where ${extra}`);
    await page.goto(`/pl/builds/${buildId}`);
    await page.getByTestId("rating-widget").getByRole("button", { name: "4 na 5" }).click();
    await expect(page.getByText("4,0 / 5 (1)").first()).toBeVisible({ timeout: 15_000 });

    await page.getByTestId("comment-form").getByRole("textbox").fill("Fajna konfiguracja!");
    await page.getByTestId("comment-form").getByRole("button", { name: "Wyślij" }).click();
    await expect(page.getByTestId("comment").filter({ hasText: "Fajna konfiguracja!" })).toBeVisible();

    await page.getByTestId("bookmark-button").click();
    await expect(page.getByTestId("bookmark-button")).toHaveAttribute("aria-pressed", "true");
    // Przycisk zmienia stan od razu (optymistycznie); czekamy na zapis w bazie przed przejściem dalej.
    await expect.poll(async () => (await one<{ n: number }>(`select count(*)::int as n from bookmarks where user_id = '${bob.id}' and build_id = '${buildId}'`)).n).toBe(1);
    await page.goto("/pl/community/saved?tab=builds");
    await expect(page.locator("#main").getByTestId("build-card").filter({ hasText: name })).toBeVisible();

    await page.goto(`/pl/builds/${buildId}`);
    await page.getByTestId("copy-build").click();
    await expect(page).toHaveURL(/\/edit\?copied=1/, { timeout: 20_000 });
    await expect(page.getByText("Skopiowano.")).toBeVisible();
    await expect(page.getByTestId("build-editor").getByLabel("Nazwa")).toHaveValue(name);
    await expect(page.getByTestId("editor-part")).toHaveCount(2);
    await expect(page.getByTestId("build-publish")).not.toBeChecked();

    const copy = await one<{ n: number; copies: number }>(
      `select (select count(*)::int from builds where copied_from = '${buildId}' and author_id = '${bob.id}' and published_at is null) as n,
              (select copy_count from builds where id = '${buildId}') as copies`,
    );
    expect(copy).toEqual({ n: 1, copies: 1 });

    // Własnego szkicu nie widać publicznie, ale autor widzi go w profilu.
    await page.goto(`/pl/u/${bob.username}`);
    await expect(page.getByTestId("profile-drafts")).toContainText(name);
    await close();
  });

  test("author gets rating and comment notifications", async ({ browser }) => {
    const { page, close } = await as(browser, alice);
    // Autor nie ocenia własnego buildu, ale widzi wyjaśnienie i średnią od innych.
    await page.goto(`/pl/builds/${buildId}`);
    await expect(page.getByTestId("rating-widget")).toHaveCount(0);
    await expect(page.getByTestId("rating-own-note")).toContainText("nie możesz go ocenić");
    await expect(page.getByText("4,0 / 5 (1)").first()).toBeVisible();
    await page.goto("/pl/community/notifications");
    await expect(page.getByText(name).first()).toBeVisible();
    await close();
  });

  test("compare two builds", async ({ page }) => {
    // Drugi opublikowany build 5" do porównania (konto testowe; znika razem z kontem).
    const other = `E2E drugi ${Date.now()}`;
    await sql(`insert into public.builds (author_id, name, category, purpose, video_system, control_system, weight_g, published_at)
               values ('${alice.id}', '${other}', '5inch', 'racing', 'hdzero', 'elrs', 560, now())`);
    await page.goto("/pl/builds?category=5inch&sort=new");
    const ours = page.locator("#main").getByTestId("build-card").filter({ hasText: name });
    const demo = page.locator("#main").getByTestId("build-card").filter({ hasText: other });
    await ours.getByTestId("compare-toggle").click();
    // Pasek porównania jest przyklejony do dołu ekranu: przewijamy kartę do środka widoku.
    await demo.getByTestId("compare-toggle").evaluate((el) => el.scrollIntoView({ block: "center" }));
    await demo.getByTestId("compare-toggle").click();
    const tray = page.getByTestId("compare-tray");
    await expect(tray).toContainText("2/3");
    await tray.getByRole("link", { name: "Porównaj" }).click();
    await expect(page).toHaveURL(/\/builds\/compare\?ids=/);
    const table = page.getByTestId("compare-table");
    await expect(table).toContainText(name);
    await expect(table).toContainText(other);
    await expect(table.locator("tr[data-diff='1']").first()).toBeVisible();
  });

  test("user reviews and bookmarks a component", async ({ browser }) => {
    const { page, close } = await as(browser, bob);
    const c = frame;
    await page.goto(`/pl/components/${c.id}`);
    await expect(page.getByTestId("used-in-builds")).toContainText(name);
    const form = page.getByTestId("review-form");
    await form.getByRole("button", { name: "5 na 5" }).click();
    await form.getByLabel("Opinia (opcjonalnie)").fill("Solidna rama (test).");
    await page.getByTestId("review-submit").click();
    await expect(form.getByText("Zapisano opinię.")).toBeVisible();
    await expect(page.getByTestId("review-list")).toContainText("Solidna rama (test).");
    await page.getByTestId("bookmark-button").click();
    await expect(page.getByTestId("bookmark-button")).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => (await one<{ n: number }>(`select count(*)::int as n from bookmarks where user_id = '${bob.id}' and component_id = '${c.id}'`)).n).toBe(1);
    await page.goto("/pl/community/saved?tab=components");
    await expect(page.getByTestId("component-card")).toHaveCount(1);

    // Usunięcie opinii przywraca liczniki komponentu.
    await page.goto(`/pl/components/${c.id}`);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Usuń opinię" }).click();
    await expect(page.getByTestId("review-list")).toHaveCount(0);
    const after = await one<{ review_count: number }>(`select review_count from components where id = '${c.id}'`);
    expect(after.review_count).toBe(0);
    await close();
  });

  test("author deletes the build together with its photo", async ({ browser }) => {
    const { page, close } = await as(browser, alice);
    await page.goto(`/pl/builds/${buildId}`);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Usuń" }).first().click();
    await expect(page).toHaveURL(/\/pl\/builds$/, { timeout: 20_000 });
    const left = await one<{ builds: number; files: number }>(
      `select (select count(*)::int from builds where id = '${buildId}') as builds,
              (select count(*)::int from storage.objects where bucket_id = 'build-media' and name like '${alice.id}/%') as files`,
    );
    expect(left).toEqual({ builds: 0, files: 0 });
    await close();
  });
});
