import { expect, test } from "./fixtures";

/** Widoczność w wyszukiwarkach: mapa strony, robots.txt, tytuły i adresy główne. */
const hasSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);

test("robots.txt points to the sitemap and hides private sections", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  const text = await res.text();
  expect(text).toMatch(/Sitemap: https?:\/\/\S+\/sitemap\.xml/);
  for (const p of ["/*/admin", "/*/messages", "/*/auth"]) expect(text).toContain(`Disallow: ${p}`);
});

test("sitemap lists public content without profiles, posts and spots", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  const urls = [...(await res.text()).matchAll(/<loc>([^<]+)/g)].map((m) => new URL(m[1]!).pathname);
  expect(urls).toEqual(expect.arrayContaining(["/pl", "/pl/builds", "/pl/techlab", "/pl/quiz"]));
  expect(urls.filter((u) => /\/(u|spots|community)\/|\/(admin|messages|auth|settings)/.test(u))).toEqual([]);
  if (hasSupabase) {
    for (const kind of ["knowledge", "components"]) expect(urls.some((u) => u.startsWith(`/pl/${kind}/`)), kind).toBe(true);
    const article = urls.find((u) => u.startsWith("/pl/knowledge/"))!;
    expect((await request.get(article)).status()).toBe(200);
  }
});

test("pages have descriptive titles and one main address", async ({ page }) => {
  await page.goto("/pl");
  await expect(page).toHaveTitle(/^FPV HUB Polska: .*drony FPV/);
  const site = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(site).toMatchObject({ "@type": "WebSite", name: "FPV HUB" });
  await page.goto("/pl/techlab?x=1");
  await expect(page).toHaveTitle(/Kalkulatory FPV/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/pl\/techlab$/);
});
