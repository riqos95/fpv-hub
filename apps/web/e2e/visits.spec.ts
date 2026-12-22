import { expect, test } from "@playwright/test";

/** Licznik odwiedzin: co wysyła przeglądarka. Żądanie jest przechwycone, więc test nie zmienia prawdziwych liczb. */
test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, "needs Supabase");

test("each page is counted once, without identifiers; automated browsers are skipped", async ({ browser, baseURL }) => {
  for (const automated of [false, true]) {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    const sent: { body: unknown; headers: Record<string, string> }[] = [];
    await page.route("**/rest/v1/rpc/track_visit", async (route) => {
      if (route.request().method() === "POST") sent.push({ body: route.request().postDataJSON(), headers: route.request().headers() });
      await route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    });
    if (!automated) await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false }));
    await page.goto("/pl/ranks?z=tiktok");
    await expect(page.getByTestId("ranks-page")).toBeVisible();
    if (automated) {
      await page.waitForTimeout(1500);
      expect(sent).toHaveLength(0);
    } else {
      await expect.poll(() => sent.map((s) => s.body)).toEqual([{ p_path: "/ranks", p_referrer: null, p_source: "tiktok" }]);
      expect(sent[0]!.headers.cookie).toBeUndefined();
      await page.goto("/pl/install");
      await expect.poll(() => sent.length).toBe(2);
    }
    await context.close();
  }
});
