import { expect, test } from "@playwright/test";

/** Wyświetlanie powiadomień przez service worker. Domyślny „headless shell” je blokuje, stąd pełny Chromium. */
test.use({ channel: "chromium" });

test("service worker shows a pushed message and keeps links on our site", async ({ page, context, baseURL }, info) => {
  test.skip(info.project.name !== "desktop", "one browser is enough");
  await context.grantPermissions(["notifications"], { origin: baseURL! });
  await page.goto("/pl");
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  const cdp = await context.newCDPSession(page);
  const id = new Promise<string>((resolve) =>
    cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => e.registrations[0] && resolve(e.registrations[0].registrationId)),
  );
  await cdp.send("ServiceWorker.enable");
  const registrationId = await id;
  const push = (data: object) =>
    cdp.send("ServiceWorker.deliverPushMessage", { origin: new URL(page.url()).origin, registrationId, data: JSON.stringify(data) });
  await push({ title: "Ola odpowiedział(a)", body: "Super dron", url: "/pl/builds", tag: "n-1" });
  await push({ title: "Zły adres", url: "https://example.com/x", tag: "n-2" });

  const shown = () =>
    page.evaluate(async () => {
      const list = await (await navigator.serviceWorker.ready).getNotifications();
      return list.map((n) => ({ title: n.title, body: n.body, url: n.data.url })).sort((a, b) => a.title.localeCompare(b.title));
    });
  const origin = new URL(page.url()).origin;
  await expect.poll(shown).toEqual([
    { title: "Ola odpowiedział(a)", body: "Super dron", url: `${origin}/pl/builds` },
    { title: "Zły adres", body: "", url: origin },
  ]);
});
