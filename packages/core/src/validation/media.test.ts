import { describe, expect, it } from "vitest";
import { AVATAR_LIMITS, avatarObjectPath, centerSquareCrop, imageExtension, isAcceptedImageType } from "./media";

describe("media helpers", () => {
  it("builds avatar path inside the user's folder", () => {
    expect(avatarObjectPath("abc-123", 42)).toBe("abc-123/avatar-42.webp");
    expect(avatarObjectPath("abc-123", 42, "jpg")).toBe("abc-123/avatar-42.jpg");
  });
  it("accepts only image types", () => {
    expect(isAcceptedImageType("image/png")).toBe(true);
    expect(isAcceptedImageType("image/svg+xml")).toBe(false);
    expect(isAcceptedImageType("video/mp4")).toBe(false);
  });
  it("center-crops to a square", () => {
    expect(centerSquareCrop(1000, 600)).toEqual({ sx: 200, sy: 0, size: 600 });
    expect(centerSquareCrop(400, 800)).toEqual({ sx: 0, sy: 200, size: 400 });
  });
  it("keeps upload limit within the storage bucket limit (2 MB)", () => {
    expect(AVATAR_LIMITS.maxUploadBytes).toBeLessThanOrEqual(2 * 1024 * 1024);
  });
});

describe("imageExtension", () => {
  it("maps encoder output types to file extensions", () => {
    expect(imageExtension("image/webp")).toBe("webp");
    expect(imageExtension("image/jpeg")).toBe("jpg");
    expect(imageExtension("image/png")).toBeNull();
  });
});
