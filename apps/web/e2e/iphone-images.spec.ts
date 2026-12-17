import { type Page, expect, test } from "@playwright/test";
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
 * Safari na iPhonie nie koduje WebP z canvas: toBlob("image/webp") zwraca PNG.
 * Symulujemy to w przeglądarce i sprawdzamy, że zdjęcia posta i awatara trafiają do storage jako JPEG.
 */
const TAG = "iosimg";

async function simulateSafariCanvas(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback, type?: string, quality?: number) {
      return original.call(this, cb, type === "image/webp" ? "image/png" : type, quality);
    };
  });
}

test.describe("images without WebP encoding (iPhone Safari)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  test.describe.configure({ mode: "serial" });

  let user: TestUser;

  test.beforeAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    user = await createTestUser(TAG);
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    if (user) {
      await removeUserFiles(user, "post-media");
      await removeUserFiles(user, "avatars");
    }
    await deleteTestUsers(TAG);
  });
  test.beforeEach(async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "runs once (desktop)");
    await simulateSafariCanvas(page);
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Hasło", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).not.toHaveURL(/\/auth\/login/, { timeout: 20_000 });
  });

  test("post photo is saved as JPEG", async ({ page }) => {
    const png = await sharp({ create: { width: 2400, height: 1600, channels: 3, background: "#ff7a1a" } }).png().toBuffer();
    await page.goto("/pl/community");
    const composer = page.getByTestId("post-composer");
    await composer.getByLabel("Treść posta").fill(`E2E iPhone ${Date.now()}`);
    await page.getByTestId("post-media-input").setInputFiles({ name: "IMG_0001.png", mimeType: "image/png", buffer: png });
    await composer.getByRole("button", { name: "Opublikuj" }).click();
    await expect(page.getByText("Opublikowano post.")).toBeVisible({ timeout: 30_000 });

    const card = page.getByTestId("post-card").filter({ hasText: "E2E iPhone" }).first();
    const img = card.locator("img[src*='/post-media/']");
    await expect(img).toHaveCount(1);
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    // Post szerokości 860 px na desktopie: przeglądarka wybiera z srcset pełne zdjęcie, nie miniaturę.
    expect(await img.evaluate((el: HTMLImageElement) => el.currentSrc)).toMatch(/\/\d+-\d+\.jpg$/);
    const media = await sql<{ width: number }>(
      `select m.width from post_media m join posts p on p.id = m.post_id where p.author_id = '${user.id}'`,
    );
    expect(media[0]?.width).toBe(1600);

    const files = await sql<{ name: string; mime: string }>(
      `select name, metadata->>'mimetype' as mime from storage.objects where bucket_id = 'post-media' and name like '${user.id}/%'`,
    );
    // Zdjęcie 1600 px + miniatura 640 px, oba jako JPEG.
    expect(files).toHaveLength(2);
    for (const f of files) {
      expect(f.name).toMatch(/\.jpg$/);
      expect(f.mime).toBe("image/jpeg");
    }
    expect(files.filter((f) => f.name.endsWith("-t.jpg"))).toHaveLength(1);
    await expect(img).toHaveAttribute("srcset", /-t\.jpg 640w, .+\.jpg 1600w/);
  });

  test("avatar is saved as JPEG", async ({ page }) => {
    const png = await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#2fa8f5" } }).png().toBuffer();
    await page.goto("/pl/settings/profile");
    await page.getByTestId("avatar-input").setInputFiles({ name: "IMG_0002.png", mimeType: "image/png", buffer: png });
    const img = page.locator("img[src*='/storage/v1/object/public/avatars/']").first();
    await expect(img).toBeVisible({ timeout: 15_000 });
    const src = (await img.getAttribute("src")) ?? "";
    expect(src).toMatch(new RegExp(`/avatars/${user.id}/avatar-\\d+\\.jpg$`));
    const res = await page.request.get(src);
    expect(res.headers()["content-type"]).toBe("image/jpeg");
  });
});
