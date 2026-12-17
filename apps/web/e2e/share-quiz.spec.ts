import { expect, type Page, test } from "@playwright/test";
import pl from "../messages/pl.json" with { type: "json" };

type QuizText = { q: string; a: string[]; why: string };
const QUESTIONS = pl.quiz.q as Record<string, QuizText>;

/** Odpowiada na bieżące pytanie: poprawnie (pierwsza odpowiedź z pliku tłumaczeń) albo błędnie. */
async function answer(page: Page, correct: boolean) {
  const run = page.getByTestId("quiz-run");
  const id = await run.getAttribute("data-question");
  const q = QUESTIONS[id!]!;
  await expect(page.getByTestId("quiz-question")).toHaveText(q.q);
  const target = correct ? q.a[0]! : q.a[1]!;
  const option = (text: string) => page.getByTestId("quiz-answer").filter({ has: page.getByText(text, { exact: true }) });
  await option(target).click();
  const feedback = page.getByTestId("quiz-feedback");
  await expect(feedback).toHaveAttribute("data-correct", String(correct));
  await expect(feedback).toContainText(q.why);
  await expect(option(q.a[0]!)).toHaveAttribute("data-state", "correct");
  if (!correct) await expect(option(target)).toHaveAttribute("data-state", "wrong");
  // Po odpowiedzi nie da się jej zmienić.
  for (const b of await page.getByTestId("quiz-answer").all()) await expect(b).toBeDisabled();
}

/** Wymiary PNG z nagłówka IHDR. */
function pngSize(buf: Buffer) {
  expect(buf.subarray(1, 4).toString("ascii")).toBe("PNG");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

async function checkOgImage(page: Page, expectedTitle: string) {
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", expectedTitle);
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute("content", "FPV HUB");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  const src = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(src).toBeTruthy();
  // Adres bezwzględny (metadataBase); lokalnie pobieramy tę samą ścieżkę z serwera testowego.
  const url = new URL(src!);
  const res = await page.request.get(url.pathname + url.search);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("image/png");
  expect(pngSize(await res.body())).toEqual({ width: 1200, height: 630 });
}

test.describe("exam quiz", () => {
  test("quick review: answers with explanations, score and mistakes to review", async ({ page }) => {
    await page.goto("/pl/quiz");
    await expect(page.getByRole("heading", { level: 1, name: "Quiz przed egzaminem" })).toBeVisible();
    await expect(page.getByTestId("quiz-disclaimer")).toContainText("nie pochodzą z oficjalnej bazy");

    await page.getByTestId("quiz-start-quick").click();
    await expect(page.getByTestId("quiz-progress")).toHaveText("Pytanie 1 z 10");

    const seen = new Set<string>();
    for (let i = 0; i < 10; i++) {
      seen.add((await page.getByTestId("quiz-run").getAttribute("data-question"))!);
      await answer(page, i >= 2); // 2 błędne, 8 poprawnych
      await page.getByTestId("quiz-next").click();
    }
    expect(seen.size).toBe(10);

    const result = page.getByTestId("quiz-result");
    await expect(result).toHaveAttribute("data-passed", "true");
    await expect(page.getByTestId("quiz-percent")).toHaveText("80%");
    await expect(page.getByTestId("quiz-score")).toHaveText("8 z 10 poprawnych");
    await expect(page.getByTestId("quiz-mistakes").locator("li")).toHaveCount(2);
    await expect(result.getByRole("link", { name: /drony\.gov\.pl/ })).toHaveAttribute("rel", /noopener/);

    // Kolejne podejście losuje od nowa.
    await page.getByTestId("quiz-retry").click();
    await expect(page.getByTestId("quiz-progress")).toHaveText("Pytanie 1 z 10");
    await page.getByTestId("quiz-quit").click();
    await expect(page.getByTestId("quiz-menu")).toBeVisible();
  });

  test("failing below 75% and the other modes", async ({ page }) => {
    await page.goto("/pl/quiz");
    await page.getByTestId("quiz-start-a2").click();
    await expect(page.getByTestId("quiz-progress")).toHaveText("Pytanie 1 z 12");
    for (let i = 0; i < 12; i++) {
      await answer(page, i < 8); // 8/12 = 67%
      await page.getByTestId("quiz-next").click();
    }
    await expect(page.getByTestId("quiz-result")).toHaveAttribute("data-passed", "false");
    await expect(page.getByTestId("quiz-percent")).toHaveText("67%");
    await expect(page.getByTestId("quiz-mistakes").locator("li")).toHaveCount(4);

    await page.getByTestId("quiz-menu-button").click();
    await page.getByTestId("quiz-start-exam").click();
    await expect(page.getByTestId("quiz-progress")).toHaveText("Pytanie 1 z 40");
  });

  test("explanations link to the cheat sheet, which links back to the quiz", async ({ page }) => {
    await page.goto("/pl/cheatsheet");
    await page.getByTestId("cheatsheet-quiz-link").click();
    await expect(page).toHaveURL(/\/pl\/quiz$/);
    await page.getByTestId("quiz-start-exam").click();
    // Pierwsze pytanie z odnośnikiem do ściągi (prawie wszystkie go mają).
    for (let i = 0; i < 40; i++) {
      await answer(page, true);
      const link = page.getByTestId("quiz-feedback").getByRole("link", { name: "Więcej w ściądze" });
      if (await link.count()) {
        await expect(link).toHaveAttribute("href", /^\/pl\/cheatsheet#[a-z]+$/);
        return;
      }
      await page.getByTestId("quiz-next").click();
    }
    throw new Error("no cheat sheet link found");
  });
});

test.describe("sharing", () => {
  test("copies the link when the system share sheet is unavailable", async ({ page, context, baseURL }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true });
    });
    await page.goto("/pl/cheatsheet");
    await page.getByTestId("share-button").click();
    await expect(page.getByTestId("share-status")).toHaveText("Link skopiowany");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}/pl/cheatsheet`);
  });

  test("uses the system share sheet with the quiz result", async ({ page, baseURL }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "share", {
        configurable: true,
        value: async (data: ShareData) => {
          (window as unknown as { __shared: ShareData }).__shared = data;
        },
      });
    });
    await page.goto("/pl/quiz");
    await page.getByTestId("quiz-start-quick").click();
    for (let i = 0; i < 10; i++) {
      await answer(page, true);
      await page.getByTestId("quiz-next").click();
    }
    await page.getByTestId("quiz-result").getByTestId("share-button").click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __shared?: ShareData }).__shared ?? null))
      .toEqual({
        title: "Quiz przed egzaminem",
        text: "Mój wynik w quizie „Szybka powtórka” w FPV HUB: 100%. Sprawdź się przed egzaminem na drona!",
        url: `${baseURL}/pl/quiz`,
      });
    await expect(page.getByTestId("share-status")).toHaveText("");
  });
});

test.describe("link previews", () => {
  test("static pages have their own preview image", async ({ page }) => {
    await page.goto("/pl/quiz");
    await checkOgImage(page, "Quiz przed egzaminem");
    await page.goto("/pl/cheatsheet");
    await checkOgImage(page, "Ściąga pilota");
    await page.goto("/pl/techlab");
    await checkOgImage(page, (await page.locator("h1").first().textContent())!.trim());
  });

  test("component and build pages preview their content", async ({ page }) => {
    test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, "catalog needs Supabase");
    await page.goto("/pl/components/c0000000-0000-4000-8000-000000000002");
    const name = (await page.locator("h1").textContent())!.trim();
    const maker = (await page.locator("h1 + p").textContent())!.trim();
    await checkOgImage(page, `${name} (${maker})`);
    await expect(page.getByTestId("share-button")).toBeVisible();

    await page.goto("/pl/builds");
    const first = page.locator('a[href^="/pl/builds/"][href*="-"]').first();
    test.skip(!(await first.count()), "no published builds");
    await first.click();
    await expect(page).toHaveURL(/\/pl\/builds\/[0-9a-f-]{36}$/);
    await checkOgImage(page, (await page.locator("h1").textContent())!.trim());
    await expect(page.getByTestId("share-button")).toBeVisible();
  });
});
