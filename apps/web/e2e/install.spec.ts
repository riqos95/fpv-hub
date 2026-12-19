import { type Page, devices, expect, test } from "@playwright/test";

/**
 * „Zainstaluj aplikację” (PWA): odnośnik w menu prowadzi do instrukcji; gdy przeglądarka pozwala
 * (beforeinstallprompt) — otwiera systemowe okno instalacji; na iPhonie pokazuje kroki dla Safari;
 * w zainstalowanej aplikacji (tryb standalone) przycisk znika.
 * Headless Chromium nie wysyła beforeinstallprompt sam, więc zdarzenie symulujemy.
 */

async function installLink(page: Page) {
  const direct = page.getByTestId("install-link").filter({ visible: true });
  if (await direct.count()) return direct.first();
  // Telefon: pozycja w menu „Więcej”.
  await page.getByRole("navigation", { name: "Nawigacja główna" }).filter({ visible: true }).first().getByRole("button", { name: /Więcej/ }).click();
  return page.getByRole("dialog").getByTestId("install-link");
}

/** Udaje zdarzenie przeglądarki „można zainstalować”; zapisuje wywołanie prompt() w window.__promptCalls. */
async function fireInstallPrompt(page: Page, outcome: "accepted" | "dismissed") {
  await page.evaluate((o) => {
    const w = window as unknown as { __promptCalls: number };
    w.__promptCalls = 0;
    const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & Record<string, unknown>;
    e.prompt = async () => {
      w.__promptCalls++;
    };
    e.userChoice = Promise.resolve({ outcome: o });
    window.dispatchEvent(e);
  }, outcome);
}

test.describe("install app", () => {
  test("menu link opens the install guide", async ({ page }) => {
    await page.goto("/pl");
    const link = await installLink(page);
    await expect(link).toHaveText("Zainstaluj aplikację");
    await link.click();
    await expect(page).toHaveURL(/\/pl\/install$/);
    await expect(page.getByRole("heading", { level: 1, name: "Zainstaluj aplikację" })).toBeVisible();
    await expect(page.getByTestId("install-android")).toContainText("Zainstaluj aplikację");
    await expect(page.getByTestId("install-ios")).toContainText("Do ekranu początkowego");
    // Zwykły Chromium bez zdarzenia instalacji: wskazówka zamiast przycisku.
    await expect(page.getByTestId("install-hint")).toBeVisible();
  });

  test("one-click install when the browser offers it", async ({ page }) => {
    await page.goto("/pl/install");
    await expect(page.getByTestId("install-hint")).toBeVisible(); // po hydracji
    await fireInstallPrompt(page, "dismissed");
    await page.getByTestId("install-now").click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __promptCalls: number }).__promptCalls)).toBe(1);
    // Odrzucone okno: zdarzenia nie da się użyć drugi raz, wracamy do instrukcji.
    await expect(page.getByTestId("install-hint")).toBeVisible();

    // Menu: kliknięcie otwiera okno instalacji zamiast przechodzić na stronę.
    await page.goto("/pl/techlab");
    const link = await installLink(page);
    await expect(link).toHaveAttribute("data-install-state", "manual");
    await fireInstallPrompt(page, "accepted");
    await expect(link).toHaveAttribute("data-install-state", "prompt");
    await link.click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __promptCalls: number }).__promptCalls)).toBe(1);
    await expect(page).toHaveURL(/\/pl\/techlab$/);
    // Zainstalowano: przycisk znika z menu.
    await expect(page.getByTestId("install-link")).toHaveCount(0);
  });
});

test.describe("install app on iPhone", () => {
  const { userAgent, viewport, deviceScaleFactor, isMobile, hasTouch } = devices["iPhone 14"];
  test.use({ userAgent, viewport, deviceScaleFactor, isMobile, hasTouch });
  test.beforeEach(({}, info) => test.skip(info.project.name !== "mobile", "iPhone emulation runs once"));

  test("shows the Safari steps", async ({ page }) => {
    await page.goto("/pl/install");
    await expect(page.getByTestId("install-hint")).toContainText("iPhone");
  });

  test("hidden when opened from the home screen (standalone)", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { get: () => true }));
    await page.goto("/pl/install");
    await expect(page.getByTestId("install-done")).toBeVisible();
    await page.getByRole("navigation", { name: "Nawigacja główna" }).filter({ visible: true }).first().getByRole("button", { name: /Więcej/ }).click();
    await expect(page.getByRole("dialog").getByTestId("feedback-link")).toBeVisible();
    await expect(page.getByRole("dialog").getByTestId("install-link")).toHaveCount(0);
  });
});
