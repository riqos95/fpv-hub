import { type BrowserContext, type Page, expect, test } from "@playwright/test";
import { createTestUser, deleteTestUsers, managementAvailable, sql, type TestUser } from "../../../supabase/tests/helpers/management";

/** Powiadomienia na telefon: włączanie, wyłączanie i wylogowanie (wyświetlanie: push-worker.spec.ts). */

/** Przeglądarka testowa nie łączy się z serwerem push, więc podstawiamy tylko samą subskrypcję. */
async function fakePushServer(context: BrowserContext, endpoint: string) {
  await context.addInitScript((url) => {
    const KEY = "e2e-push";
    const make = () => ({
      endpoint: url,
      toJSON: () => ({ endpoint: url, keys: { p256dh: `B${"A".repeat(86)}`, auth: "A".repeat(22) } }),
      unsubscribe: async () => {
        localStorage.removeItem(KEY);
        return true;
      },
    });
    let permission = localStorage.getItem(KEY) ? "granted" : "default";
    Object.defineProperty(Notification, "permission", { get: () => permission });
    Notification.requestPermission = async () => (permission = "granted") as NotificationPermission;
    PushManager.prototype.getSubscription = async () => (localStorage.getItem(KEY) ? make() : null) as never;
    PushManager.prototype.subscribe = async (o) => {
      if ((o?.applicationServerKey as Uint8Array).length !== 65) throw new Error("bad key");
      localStorage.setItem(KEY, "1");
      return make() as never;
    };
  }, endpoint);
}

test.describe("push settings (Supabase)", () => {
  const TAG = "pshe";
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  test.beforeEach(({}, info) => test.skip(info.project.name !== "mobile", "flow runs once (mobile)"));

  let user: TestUser;
  test.beforeAll(async ({}, info) => {
    if (info.project.name === "mobile") user = await createTestUser(TAG);
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name === "mobile") await deleteTestUsers(TAG);
  });

  const devices = async () =>
    (await sql<{ n: number }>(`select count(*)::int n from public.push_subscriptions where user_id = '${user.id}'`))[0]!.n;

  async function login(page: Page) {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Hasło", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).toHaveURL(/\/pl$/, { timeout: 20_000 });
  }

  test("turn on from the notifications page, turn off in settings, log out", async ({ page, context }) => {
    test.setTimeout(90_000);
    await fakePushServer(context, `https://fcm.googleapis.com/fcm/send/fpvtest-${crypto.randomUUID()}`);
    await login(page);

    await page.goto("/pl/community/notifications");
    const offer = page.getByTestId("push-offer");
    await offer.getByRole("button", { name: "Włącz na tym urządzeniu" }).click();
    await expect(offer).toHaveCount(0, { timeout: 15_000 });
    expect(await devices()).toBe(1);

    await page.goto("/pl/settings/notifications");
    const manager = page.getByTestId("push-manager");
    await expect(manager).toHaveAttribute("data-state", "on");
    // Zakładki ustawień mieszczą się na telefonie (nic nie wychodzi poza ekran).
    const card = (await manager.boundingBox())!;
    expect(card.x + card.width).toBeLessThanOrEqual(page.viewportSize()!.width - card.x + 1);
    await manager.getByRole("button", { name: "Wyłącz na tym urządzeniu" }).click();
    await expect(manager).toHaveAttribute("data-state", "off");
    await expect.poll(devices).toBe(0);

    await manager.getByRole("button", { name: "Włącz na tym urządzeniu" }).click();
    await expect(manager).toHaveAttribute("data-state", "on", { timeout: 15_000 });
    expect(await devices()).toBe(1);

    await page.getByRole("button", { name: "Wyloguj" }).first().click();
    await expect.poll(devices, { timeout: 15_000 }).toBe(0);
  });
});
