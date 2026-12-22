import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { type Page, expect, test } from "./fixtures";
import {
  createTestUser,
  deleteTestUsers,
  managementAvailable,
  removeUserFiles,
  sql,
  type TestUser,
} from "../../../supabase/tests/helpers/management";

/**
 * Film większy niż limit bucketu (20 MB) jest zmniejszany w przeglądarce przed wysyłką:
 * do storage trafia MP4 ≤ 20 MB w 1280×720. Mały film w niskiej rozdzielczości idzie bez zmian.
 * Pliki testowe generuje ffmpeg (nie trzymamy ich w repozytorium).
 */
const TAG = "vidup";
const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

function makeVideo(file: string, size: string, fps: number, seconds: number, bitrate: string) {
  execFileSync("ffmpeg", [
    "-v", "error", "-y",
    "-f", "lavfi", "-i", `testsrc2=size=${size}:rate=${fps},noise=alls=30:allf=t`,
    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
    "-t", String(seconds),
    "-c:v", "libx264", "-preset", "ultrafast", "-b:v", bitrate, "-maxrate", bitrate, "-bufsize", bitrate,
    "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", file,
  ]);
}

// Jedyny test, który naprawdę odtwarza wysłany film.
test.use({ allowVideo: true });

test.describe("video upload (Supabase)", () => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL || !managementAvailable, "needs Supabase project + management token");
  test.skip(!hasFfmpeg, "needs ffmpeg to generate test videos");
  test.describe.configure({ mode: "serial" });

  let user: TestUser;
  const dir = path.join(process.cwd(), "test-results", "videos");
  const big = path.join(dir, "fpv-1080p60.mp4");
  const small = path.join(dir, "fpv-360p.mp4");

  test.beforeAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    mkdirSync(dir, { recursive: true });
    makeVideo(big, "1920x1080", 60, 15, "20M");
    makeVideo(small, "640x360", 30, 4, "1M");
    user = await createTestUser(TAG);
  });
  test.afterAll(async ({}, info) => {
    if (info.project.name !== "desktop") return;
    if (user) await removeUserFiles(user, "post-media");
    await deleteTestUsers(TAG);
  });
  test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "flow runs once (desktop)"));

  async function login(page: Page) {
    await page.goto("/pl/auth/login");
    await page.getByLabel("E-mail").fill(user.email);
    await page.getByLabel("Hasło", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Zaloguj się" }).click();
    await expect(page).not.toHaveURL(/\/auth\/login/, { timeout: 20_000 });
  }

  async function publishWithVideo(page: Page, file: string, text: string) {
    await page.goto("/pl/community");
    const composer = page.getByTestId("post-composer");
    await composer.getByLabel("Treść posta").fill(text);
    await page.getByTestId("post-media-input").setInputFiles(file);
    await expect(composer.getByText("Do 4 zdjęć")).toContainText("do 1 GB");
    await composer.getByRole("button", { name: "Opublikuj" }).click();
    return composer;
  }

  const stored = (postText: string) =>
    sql<{ name: string; size: string; mimetype: string; width: number; height: number; thumb_path: string | null; thumb_size: string | null }>(
      `select o.name, o.metadata->>'size' as size, o.metadata->>'mimetype' as mimetype, m.width, m.height, m.thumb_path,
              (select t.metadata->>'size' from storage.objects t where t.bucket_id = 'post-media' and t.name = m.thumb_path) as thumb_size
         from public.posts p
         join public.post_media m on m.post_id = p.id and m.kind = 'video'
         join storage.objects o on o.bucket_id = 'post-media' and o.name = m.path
        where p.author_id = '${user.id}' and p.body = '${postText}'`,
    );

  test("a 38 MB 1080p60 video is shrunk in the browser before upload", async ({ page }) => {
    test.setTimeout(180_000);
    const inputSize = statSync(big).size;
    expect(inputSize).toBeGreaterThan(20 * 1024 * 1024);
    await login(page);
    const text = `E2E duży film ${Date.now()}`;
    const composer = await publishWithVideo(page, big, text);
    await expect(composer.getByRole("button", { name: /Zmniejszam film… \d+%/ })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Opublikowano post.")).toBeVisible({ timeout: 150_000 });

    const [row] = await stored(text);
    expect(row).toBeTruthy();
    expect(row!.name).toMatch(/\.mp4$/);
    expect(row!.mimetype).toBe("video/mp4");
    expect(Number(row!.size)).toBeLessThanOrEqual(20 * 1024 * 1024);
    expect(Number(row!.size)).toBeLessThan(inputSize / 2);
    expect([row!.width, row!.height]).toEqual([1280, 720]);
    // Klatka filmu zapisana jako miniaturka (plakat) obok filmu.
    expect(row!.thumb_path).toMatch(/-t\.(webp|jpg)$/);
    expect(Number(row!.thumb_size)).toBeGreaterThan(0);
    expect(Number(row!.thumb_size)).toBeLessThanOrEqual(300 * 1024);

    // Film w poście da się odtworzyć (przeglądarka odczytuje metadane wysłanego pliku).
    const video = page.getByTestId("post-card").filter({ hasText: text }).first().locator("video");
    await expect(video).toHaveAttribute("src", /\/post-media\/.+\.mp4$/);
    await expect(video).toHaveAttribute("poster", /\/post-media\/.+-t\.(webp|jpg)$/);
    // Bez dotknięcia nic się nie pobiera (transfer Supabase); po uruchomieniu film gra.
    await expect(video).toHaveAttribute("preload", "none");
    expect(await video.evaluate((v: HTMLVideoElement) => v.readyState)).toBe(0);
    await video.evaluate((v: HTMLVideoElement) => {
      v.muted = true;
      return v.play();
    });
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState >= 1 && v.videoWidth), { timeout: 20_000 }).toBe(1280);

    // Strona główna: najnowsze posty pokazują klatkę filmu jako miniaturkę.
    await expect
      .poll(
        async () => {
          await page.goto("/pl");
          const thumb = page.getByTestId("latest-post").filter({ hasText: text }).first().getByTestId("latest-post-thumb");
          return (await thumb.count()) ? thumb.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth) : 0;
        },
        { timeout: 60_000, intervals: [2_000] },
      )
      .toBe(640);
  });

  test("a small low-resolution video is uploaded unchanged", async ({ page }) => {
    test.setTimeout(180_000); // strona główna odświeża się co 60 s (ISR)
    await login(page);
    const text = `E2E mały film ${Date.now()}`;
    await publishWithVideo(page, small, text);
    await expect(page.getByText("Opublikowano post.")).toBeVisible({ timeout: 60_000 });
    const [row] = await stored(text);
    expect(Number(row!.size)).toBe(statSync(small).size);
    expect([row!.width, row!.height]).toEqual([640, 360]);
    expect(row!.thumb_path).toMatch(/-t\.(webp|jpg)$/);

    // Starszy film bez zapisanej klatki: strona główna pokazuje znak odtwarzania i nie pobiera filmu.
    await sql(`update public.post_media set thumb_path = null where path = '${row!.name}'`);
    const videoRequests: string[] = [];
    page.on("request", (r) => r.url().includes(".mp4") && videoRequests.push(r.url()));
    await expect
      .poll(
        async () => {
          await page.goto("/pl");
          const post = page.getByTestId("latest-post").filter({ hasText: text }).first();
          return (await post.getByTestId("latest-post-media").count()) + 10 * (await post.getByTestId("latest-post-thumb").count());
        },
        { timeout: 120_000, intervals: [3_000] },
      )
      .toBe(1);
    await page.goto("/pl/community");
    const video = page.getByTestId("post-card").filter({ hasText: text }).first().locator("video");
    await expect(video).toHaveAttribute("src", /\.mp4$/);
    await expect(video).not.toHaveAttribute("poster", /.+/);
    await page.waitForTimeout(1_500);
    expect(videoRequests).toEqual([]);
  });
});
