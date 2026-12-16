import { describe, expect, it } from "vitest";
import { getSiteUrl } from "./env";

describe("getSiteUrl", () => {
  it("prefers the explicit URL", () => {
    expect(getSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://fpvhub.pl/", VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "x.vercel.app" })).toBe("https://fpvhub.pl");
  });
  it("uses the Vercel production domain in production", () => {
    expect(getSiteUrl({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "fpv-hub.vercel.app", VERCEL_URL: "fpv-hub-abc123.vercel.app" })).toBe("https://fpv-hub.vercel.app");
  });
  it("uses the stable branch URL in previews", () => {
    expect(getSiteUrl({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "fpv-hub-git-x.vercel.app", VERCEL_URL: "fpv-hub-abc.vercel.app" })).toBe("https://fpv-hub-git-x.vercel.app");
  });
  it("falls back to localhost", () => {
    expect(getSiteUrl({})).toBe("http://localhost:3000");
  });
});
