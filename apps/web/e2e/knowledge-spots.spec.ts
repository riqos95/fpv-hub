import { type Browser, type Page, expect, test } from "@playwright/test";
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
 * Baza wiedzy i miejscówki end-to-end na prawdziwym Supabase:
 *  - szkielety artykułów (oznaczone), filtry, wyszukiwarka, ostrzeżenie przy przepisach,
 *  - edytor tylko dla redakcji z MFA; Markdown bez wykonywania HTML/JS,
 *  - miejscówka z ukrytą dokładną lokalizacją: inni nie dostają dokładnych współrzędnych w ogóle,
 *  - ocena, komentarz, zapis, zgłoszenie, filtry, usunięcie z plikami.
 */
const TAG = "kbsp";
const EXACT = { lat: 52.229676, lng: 21.012229 };

async function one<T>(query: string): Promise<T> {
  const [row] = await sql<T>(query);
  if (!row) throw new Error(`no rows: ${query}`);
  return row;
}

const jpgPromise = sharp({ create: { width: 90, height: 60, channels: 3, background: { r: 40, g: 160, b: 90 } } })
  .jpeg()
  .toBuffer();

test.describe("knowledge base & spots (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  test.describe.configure({ mode: "serial" });

  let mod: TestUser;
  let alice: TestUser;
  let bob: TestUser;
  let totpSecret = "";
  let spotId = "";
  const code = () => new TOTP({ secret: Secret.fromBase32(totpSecret), digits: 6, period: 30 }).generate();
  const articleTitle = `E2E artykuł ${Date.now()}`;
  const spotName = `E2E łąka ${Date.now()}`;

  test.beforeAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    mod = await createTestUser(TAG);
    alice = await createTestUser(TAG);
    bob = await createTestUser(TAG);
    // Rolę nadaje tylko właściciel/baza; w teście robimy to bezpośrednio przez Management API.
    await sql(`insert into public.user_roles (user_id, role) values ('${mod.id}', 'moderator')`);
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    for (const u of [alice, bob]) if (u) await removeUserFiles(u, "spot-media");
    if (mod) await removeUserFiles(mod, "article-media");
    await sql(`delete from public.articles where author_id in (select id from auth.users where email like 'fpvtest-${TAG}-%')`);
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

  // ------------------------------------------------------------------ baza wiedzy
  test("knowledge base lists editorial guides, filters, search and the regulations warning", async ({ page }) => {
    await page.goto("/pl/knowledge");
    await expect(page.getByRole("heading", { level: 1, name: "Baza wiedzy" })).toBeVisible();
    const cards = page.getByTestId("article-card");
    expect(await cards.count()).toBeGreaterThanOrEqual(14);
    await expect(cards.first().getByTestId("demo-badge")).toHaveText("Poradnik redakcji");
    await expect(page.getByTestId("article-new")).toHaveCount(0);

    await page.getByTestId("knowledge-categories").getByRole("link", { name: /^Przepisy/ }).click();
    await expect(page).toHaveURL(/category=regulations/);
    await expect(cards).toHaveCount(1);
    await cards.first().click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Przepisy: od czego zacząć/);
    await expect(page.getByTestId("regulations-warning")).toContainText("obowiązuje aktualne prawo");
    await expect(page.getByTestId("markdown").getByRole("heading", { name: "Oficjalne źródła" })).toBeVisible();

    await page.goto("/pl/knowledge");
    await page.getByLabel("Szukaj").fill("failsafe");
    await page.getByRole("button", { name: "Szukaj" }).click();
    await expect(page).toHaveURL(/q=failsafe/);
    await expect(cards.nth(1)).toBeVisible();
    await page.getByLabel("Poziom").selectOption("advanced");
    await page.getByRole("button", { name: "Szukaj" }).click();
    await expect(page).toHaveURL(/level=advanced/);
    await expect(cards.first()).toBeVisible();
    for (const text of await cards.allInnerTexts()) expect(text).toContain("Zaawansowany");
  });

  test("regular users cannot open the article editor", async ({ browser }) => {
    const s = await as(browser, alice);
    const res = await s.page.goto("/pl/knowledge/new");
    expect(res?.status()).toBe(404);
    await s.close();
  });

  test("moderator needs MFA, then writes a safe markdown article with preview", async ({ page }) => {
    await login(page, mod);
    await page.goto("/pl/knowledge/new");
    await expect(page.getByTestId("article-mfa-required")).toBeVisible();

    // Włączenie MFA podnosi sesję do aal2.
    await page.goto("/pl/settings/security");
    await page.getByRole("button", { name: "Włącz MFA" }).click();
    totpSecret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
    await page.getByLabel("Kod z aplikacji").fill(code());
    await page.getByRole("button", { name: "Potwierdź i włącz" }).click();
    await expect(page.getByText("MFA zostało włączone.")).toBeVisible();

    await page.goto("/pl/knowledge/new");
    const editor = page.getByTestId("article-editor");
    await expect(editor).toBeVisible();
    await editor.getByLabel("Tytuł").fill(articleTitle);
    await editor.getByLabel("Kategoria").selectOption({ label: "Betaflight" });
    await editor.getByLabel("Poziom trudności").selectOption("intermediate");
    const body = [
      "## Konfiguracja portów",
      "Ustaw **UART** w zakładce *Ports*.",
      "",
      "- krok pierwszy",
      "- krok drugi",
      "",
      '<script>window.__xss = 1</script> <img src=x onerror="window.__xss = 2">',
      "",
      "[zły link](javascript:alert(1)) i [dobry](https://betaflight.com)",
    ].join("\n");
    await editor.getByLabel("Treść (Markdown)").fill(body);
    const preview = page.getByTestId("article-preview");
    await expect(preview.getByRole("heading", { name: "Konfiguracja portów" })).toBeVisible();
    await expect(preview.locator("strong")).toHaveText("UART");

    // Obraz: kompresja w przeglądarce, plik w folderze autora, wstawiony jako Markdown.
    await page.getByTestId("article-image-input").setInputFiles({ name: "schemat.jpg", mimeType: "image/jpeg", buffer: await jpgPromise });
    await expect(editor.getByLabel("Treść (Markdown)")).toHaveValue(/!\[opis obrazu\]\(https:\/\/.+\/article-media\/.+\.(webp|jpg)\)/, { timeout: 20_000 });
    await expect(preview.locator("img")).toHaveCount(1);

    await page.getByTestId("article-publish").check();
    await page.getByTestId("article-save").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(articleTitle, { timeout: 20_000 });
    const md = page.getByTestId("markdown");
    await expect(md.getByRole("heading", { name: "Konfiguracja portów" })).toBeVisible();
    await expect(md.locator("li")).toHaveCount(2);
    await expect(md.locator("script")).toHaveCount(0);
    await expect(md.locator("img")).toHaveCount(1);
    await expect(md.getByText("<script>window.__xss = 1</script>", { exact: false })).toBeVisible();
    await expect(md.locator("a", { hasText: "zły link" })).toHaveCount(0);
    await expect(md.getByRole("link", { name: "dobry" })).toHaveAttribute("rel", /noopener/);
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();

    const row = await one<{ is_demo: boolean; published: boolean }>(
      `select is_demo, published_at is not null as published from public.articles where title = '${articleTitle}'`,
    );
    expect(row).toEqual({ is_demo: false, published: true });
    const audit = await one<{ n: number }>(
      `select count(*)::int as n from public.admin_audit_log where actor_id = '${mod.id}' and action = 'articles.insert'`,
    );
    expect(audit.n).toBe(1);

    // Edycja: zmiana zajawki.
    await page.getByTestId("article-edit").click();
    await page.getByTestId("article-editor").getByLabel("Zajawka").fill("Zajawka po edycji");
    await page.getByTestId("article-save").click();
    await expect(page.getByText("edytowano")).toBeVisible({ timeout: 20_000 });
  });

  test("users comment on and save articles; staff deletes the article", async ({ browser, page }) => {
    const slug = (await one<{ slug: string }>(`select slug from public.articles where title = '${articleTitle}'`)).slug;
    const s = await as(browser, bob);
    await s.page.goto(`/pl/knowledge/${slug}`);
    await expect(s.page.getByTestId("article-edit")).toHaveCount(0);
    await s.page.getByTestId("bookmark-button").click();
    await expect
      .poll(async () => (await one<{ n: number }>(`select count(*)::int as n from public.bookmarks where user_id = '${bob.id}' and article_id is not null`)).n)
      .toBe(1);
    await s.page.getByTestId("comment-form").getByRole("textbox").fill("Dzięki, przydatne!");
    await s.page.getByTestId("comment-form").getByRole("button", { name: "Wyślij" }).click();
    await expect(s.page.getByText("Dzięki, przydatne!")).toBeVisible();
    await s.page.goto("/pl/community/saved?tab=articles");
    await expect(s.page.getByTestId("article-card")).toContainText(articleTitle);
    await s.close();

    // Moderator dostaje powiadomienie o komentarzu i usuwa artykuł (sesja MFA z kodem).
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(mod.email);
    await page.getByLabel("Hasło", { exact: true }).fill(mod.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).toHaveURL(/\/auth\/mfa/);
    for (let i = 0; i < 4; i++) {
      await page.getByLabel("Kod z aplikacji uwierzytelniającej").fill(code());
      await page.getByRole("button", { name: "Potwierdź" }).click();
      if (await page.waitForURL((u) => !u.pathname.includes("/auth/mfa"), { timeout: 8_000 }).then(() => true).catch(() => false)) break;
    }
    await page.goto("/pl/community/notifications");
    await expect(page.getByText("skomentował(a) Twój artykuł")).toBeVisible();
    await page.goto(`/pl/knowledge/${slug}/edit`);
    page.once("dialog", (d) => d.accept());
    await page.getByTestId("article-delete").click();
    await expect(page).toHaveURL(/\/pl\/knowledge$/, { timeout: 20_000 });
    expect((await one<{ n: number }>(`select count(*)::int as n from public.articles where slug = '${slug}'`)).n).toBe(0);
    // Obraz usuniętego artykułu znika z bucketu (oszczędność miejsca).
    await expect
      .poll(async () => (await one<{ n: number }>(`select count(*)::int as n from storage.objects where bucket_id = 'article-media' and name like '${mod.id}/%'`)).n)
      .toBe(0);
  });

  // ------------------------------------------------------------------ miejscówki
  test("spots page shows the legality disclaimer and the map", async ({ page }) => {
    await page.goto("/pl/spots");
    await expect(page.getByTestId("spots-disclaimer")).toContainText("Mapa nie oznacza, że lot jest legalny");
    await expect(page.getByTestId("spot-map")).toBeVisible();
    await expect(page.locator(".leaflet-control-attribution")).toContainText("OpenStreetMap");
  });

  test("author adds a spot with hidden exact location and a photo", async ({ browser }) => {
    const s = await as(browser, alice);
    const page = s.page;
    await page.goto("/pl/spots/new");
    const form = page.getByTestId("spot-editor");
    await form.getByLabel("Nazwa").fill(spotName);
    await form.getByLabel("Rodzaj terenu").selectOption("field");
    await form.getByLabel("Dostępność").selectOption("permission");
    await form.getByLabel("Przeszkody").fill("Linia energetyczna od wschodu");
    await expect(page.getByTestId("spot-hide-exact")).toBeChecked();
    // Bez lokalizacji formularz pokazuje błąd przy mapie.
    await page.getByTestId("spot-save").click();
    await expect(page.getByText("Zaznacz miejsce na mapie.")).toBeVisible();
    await page.getByTestId("spot-coords").fill(`${EXACT.lat}, ${EXACT.lng}`);
    await page.getByTestId("spot-coords-apply").click();
    await expect(page.getByTestId("spot-public-preview")).toContainText("52.22");
    await page.getByTestId("spot-images").setInputFiles({ name: "laka.jpg", mimeType: "image/jpeg", buffer: await jpgPromise });
    await page.getByTestId("spot-save").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(spotName, { timeout: 30_000 });
    spotId = page.url().split("/spots/")[1]!.split(/[?#]/)[0]!;
    await expect(page.getByTestId("spot-gallery").locator("img")).toHaveCount(1);
    // Autor widzi dokładną pozycję.
    await expect(page.getByTestId("spot-info")).toContainText("52,22968");
    await expect(page.getByTestId("spot-position-note")).toContainText("bo jesteś autorem");

    const row = await one<{ public_lat: string; public_lng: string; exact_lat: string }>(
      `select s.public_lat::text, s.public_lng::text, l.lat::text as exact_lat from public.spots s join public.spot_locations l on l.spot_id = s.id where s.id = '${spotId}'`,
    );
    expect(row).toEqual({ public_lat: "52.22000", public_lng: "21.00000", exact_lat: "52.229676" });
    const media = await one<{ path: string }>(`select path from public.spot_media where spot_id = '${spotId}'`);
    expect(media.path.startsWith(`${alice.id}/${spotId}/`)).toBe(true);
    await s.close();
  });

  test("others see only the rounded position (not even in the HTML) and can rate, comment, save, report", async ({ browser, page }) => {
    await page.goto(`/pl/spots/${spotId}`);
    await expect(page.getByTestId("spots-disclaimer")).toBeVisible();
    await expect(page.getByTestId("spot-position-note")).toContainText("Autor ukrył dokładną lokalizację");
    const html = await page.content();
    expect(html).not.toContain("52.229676");
    expect(html).not.toContain("52.22968");
    expect(html).not.toContain("52,22968");
    await expect(page.getByTestId("spot-info")).toContainText("52,22");

    const s = await as(browser, bob);
    const p = s.page;
    await p.goto(`/pl/spots/${spotId}`);
    expect(await p.content()).not.toContain("52.229676");
    await p.getByTestId("rating-widget").getByRole("button", { name: "4 na 5" }).click();
    await expect
      .poll(async () => (await one<{ c: number }>(`select rating_count as c from public.spots where id = '${spotId}'`)).c)
      .toBe(1);
    await p.getByTestId("bookmark-button").click();
    await p.getByTestId("comment-form").getByRole("textbox").fill("Fajne miejsce, ale uwaga na linię.");
    await p.getByTestId("comment-form").getByRole("button", { name: "Wyślij" }).click();
    await expect(p.getByText("Fajne miejsce, ale uwaga na linię.")).toBeVisible();
    await p.getByTestId("spot-report").click();
    await p.getByRole("dialog").getByLabel("Możliwe naruszenie prawa").check();
    await p.getByRole("dialog").getByRole("button", { name: "Wyślij zgłoszenie" }).click();
    await expect
      .poll(async () => (await one<{ n: number }>(`select count(*)::int as n from public.reports where spot_id = '${spotId}' and reporter_id = '${bob.id}'`)).n)
      .toBe(1);
    await p.goto("/pl/community/saved?tab=spots");
    await expect(p.getByTestId("spot-card")).toContainText(spotName);

    // Filtry mapy.
    await p.goto("/pl/spots?terrain=field&access=permission");
    await expect(p.locator("#main").getByTestId("spot-list")).toContainText(spotName);
    await p.goto("/pl/spots?terrain=forest");
    await expect(p.getByTestId("spot-list").getByText(spotName)).toHaveCount(0);
    await s.close();
  });

  test("author deletes the spot together with its photos", async ({ browser }) => {
    const s = await as(browser, alice);
    await s.page.goto(`/pl/spots/${spotId}/edit`);
    s.page.once("dialog", (d) => d.accept());
    await s.page.getByTestId("spot-delete").click();
    await expect(s.page).toHaveURL(/\/pl\/spots$/, { timeout: 20_000 });
    expect((await one<{ n: number }>(`select count(*)::int as n from public.spots where id = '${spotId}'`)).n).toBe(0);
    expect(
      (await one<{ n: number }>(`select count(*)::int as n from storage.objects where bucket_id = 'spot-media' and name like '${alice.id}/${spotId}/%'`)).n,
    ).toBe(0);
    await s.close();
  });
});
