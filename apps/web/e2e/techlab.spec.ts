import { expect, test } from "@playwright/test";
import {
  createTestComponent,
  createTestUser,
  deleteTestComponents,
  deleteTestUsers,
  managementAvailable,
  sql,
} from "../../../supabase/tests/helpers/management";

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
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "runs once (desktop)"));

  // Własne dane testowe: konto, część z ceną i masą oraz dwa opublikowane buildy (znikają po teście).
  const TAG = "tlab";
  const stamp = Date.now();
  const freestyle = `E2E tl freestyle ${stamp}`;
  const whoop = `E2E tl whoop ${stamp}`;
  let frameName = "";

  test.beforeAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    const u = await createTestUser(TAG);
    await deleteTestComponents(TAG);
    const frame = await createTestComponent(TAG, { category: "frames", name: "rama 5", pricePln: 300, specs: { weight_g: 120 } });
    frameName = frame.name;
    await sql(`
      with f as (
        insert into public.builds (author_id, name, category, purpose, video_system, control_system, weight_g, published_at)
        values ('${u.id}', '${freestyle}', '5inch', 'freestyle', 'analog', 'elrs', 650, now()) returning id
      ), w as (
        insert into public.builds (author_id, name, category, purpose, video_system, control_system, weight_g, published_at)
        values ('${u.id}', '${whoop}', 'whoop', 'indoor', 'analog', 'elrs', 25, now()) returning id
      )
      insert into public.build_components (build_id, slot, component_id, custom_name, quantity, price_pln, position)
      select id, 'frame', '${frame.id}'::uuid, null, 1, null, 0 from f
      union all select id, 'motors', null, 'Silnik testowy', 4, 100, 1 from f
      union all select id, 'frame', null, 'Rama whoop testowa', 1, 50, 0 from w`);
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    await deleteTestUsers(TAG);
    await deleteTestComponents(TAG);
  });

  test("loads builds into the weight and cost calculators", async ({ page }) => {
    await page.goto("/pl/techlab");
    const weightPicker = page.getByTestId("weight-build-picker");
    await weightPicker.getByRole("textbox").fill(freestyle);
    await weightPicker.getByTestId("build-option").first().click();
    await expect(page.getByTestId("weight-loaded")).toContainText(freestyle);
    // Części z bazy mają masy ze specyfikacji; brakujące są wyraźnie wskazane, a wynik liczy się z reszty.
    await expect(page.getByTestId("weight-result")).toContainText(" g");
    await expect(page.getByTestId("weight-shares")).toContainText(frameName);

    const costPicker = page.getByTestId("cost-build-picker");
    await costPicker.getByRole("textbox").fill(freestyle);
    await costPicker.getByTestId("build-option").first().click();
    // 300 zł (rama z bazy) + 4 × 100 zł (silniki spoza bazy).
    await expect(page.getByTestId("cost-total").first()).toContainText("700");
    await costPicker.getByRole("textbox").fill(whoop);
    await costPicker.getByTestId("build-option").first().click();
    await expect(page.getByTestId("cost-total")).toHaveCount(2);
    await expect(page.getByTestId("cost-delta").nth(0)).toContainText("+");
    await expect(page.getByTestId("cost-delta").nth(1)).toHaveText("0");
  });
});
