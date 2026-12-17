import { expect, test } from "@playwright/test";

/** Tech Lab: kalkulatory liczą w przeglądarce, pokazują założenia i walidują dane. */
test.describe("techlab", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/pl/techlab");
  });

  test("every calculator shows assumptions and the page shows a disclaimer", async ({ page }) => {
    await expect(page.getByTestId("techlab-disclaimer")).toBeVisible();
    for (const id of ["flight_time", "battery", "weight", "cost", "kv_propulsion", "vtx_power", "video_systems"]) {
      await expect(page.getByTestId(`calc-${id}`).getByTestId("assumptions")).toBeVisible();
    }
  });

  test("flight time from capacity and current, with current from a log", async ({ page }) => {
    const calc = page.getByTestId("calc-flight_time");
    const result = page.getByTestId("ft-result");
    await expect(result).toContainText("Uzupełnij pola");
    await page.getByTestId("ft-capacity").fill("1500");
    await page.getByTestId("ft-current").fill("20");
    await expect(result).toContainText("3:36");
    // 1200 mAh w 240 s = 18 A.
    await page.getByTestId("ft-consumed").fill("1200");
    await page.getByTestId("ft-seconds").fill("240");
    await page.getByTestId("ft-use-current").click();
    await expect(page.getByTestId("ft-current")).toHaveValue("18");
    await expect(result).toContainText("4:00");
    // Walidacja: wartość spoza zakresu.
    await page.getByTestId("ft-current").fill("0");
    await expect(calc.getByText("Dozwolony zakres")).toBeVisible();
    await expect(result).toContainText("Uzupełnij pola");
  });

  test("battery voltages and energy", async ({ page }) => {
    const result = page.getByTestId("bat-result");
    await expect(result).toContainText("22,2 V");
    await expect(result).toContainText("24,42 Wh");
    await page.getByTestId("bat-c").fill("100");
    await expect(result).toContainText("110 A");
    await page.getByTestId("bat-cells").fill("2,5");
    await expect(page.getByTestId("calc-battery").getByText("Wpisz liczbę całkowitą.")).toBeVisible();
  });

  test("propulsion and VTX conversions", async ({ page }) => {
    await expect(page.getByTestId("prop-result")).toContainText("43");
    await expect(page.getByTestId("prop-result")).toContainText("158 km/h");
    await page.getByTestId("vtx-mw").fill("1000");
    await expect(page.getByTestId("vtx-dbm")).toHaveValue("30");
    await page.getByTestId("vtx-dbm").fill("20");
    await expect(page.getByTestId("vtx-mw")).toHaveValue("100");
    await expect(page.getByTestId("vtx-result")).toContainText("× 2");
    await expect(page.getByTestId("calc-vtx_power").getByText("Sprawdź aktualne przepisy")).toBeVisible();
  });

  test("weight shares and thrust-to-weight", async ({ page }) => {
    const calc = page.getByTestId("calc-weight");
    const names = calc.getByLabel("Nazwa");
    await names.nth(0).fill("Rama");
    await calc.getByTestId("weight-grams").nth(0).fill("150");
    await names.nth(1).fill("Bateria");
    await calc.getByTestId("weight-grams").nth(1).fill("250");
    await calc.getByLabel("Bateria", { exact: true }).nth(1).check();
    await page.getByTestId("weight-thrust").fill("1000");
    const result = page.getByTestId("weight-result");
    await expect(result).toContainText("400 g");
    await expect(result).toContainText("62,5%");
    await expect(result).toContainText("10 : 1");
    await expect(page.getByTestId("weight-shares")).toContainText("Rama");
  });

  test("video systems table is marked as indicative", async ({ page }) => {
    const table = page.getByTestId("video-table");
    for (const name of ["Analog", "HDZero", "Walksnail"]) await expect(table).toContainText(name);
    await expect(page.getByTestId("calc-video_systems")).toContainText("do weryfikacji");
  });
});

test.describe("techlab with builds (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, "needs Supabase project");
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "runs once (desktop)"));

  test("loads demo builds into the weight and cost calculators", async ({ page }) => {
    await page.goto("/pl/techlab");
    const weightPicker = page.getByTestId("weight-build-picker");
    await weightPicker.getByRole("textbox").fill("freestyle 5");
    await weightPicker.getByTestId("build-option").first().click();
    await expect(page.getByTestId("weight-loaded")).toContainText("Przykładowy freestyle 5");
    // Części z bazy mają masy ze specyfikacji; brakujące są wyraźnie wskazane, a wynik liczy się z reszty.
    await expect(page.getByTestId("weight-result")).toContainText(" g");
    await expect(page.getByTestId("weight-shares")).toContainText("Przykładowa rama freestyle 5");

    const costPicker = page.getByTestId("cost-build-picker");
    await costPicker.getByRole("textbox").fill("freestyle 5");
    await costPicker.getByTestId("build-option").first().click();
    await expect(page.getByTestId("cost-total").first()).toContainText("1505");
    await costPicker.getByRole("textbox").fill("whoop");
    await costPicker.getByTestId("build-option").first().click();
    await expect(page.getByTestId("cost-total")).toHaveCount(2);
    await expect(page.getByTestId("cost-delta").nth(0)).toContainText("+");
    await expect(page.getByTestId("cost-delta").nth(1)).toHaveText("0");
  });
});
