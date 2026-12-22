import { describe, expect, it } from "vitest";
import {
  POST_MEDIA_LIMITS,
  commentSchema,
  decodeFeedCursor,
  encodeFeedCursor,
  normalizeUserSearch,
  postCreateSchema,
  postMediaPath,
  reportSchema,
  scaleToFit,
  needsThumbnail,
  thumbnailSize,
  thumbnailPath,
  imageSrcSet,
  tokenizeText,
  mentionQuery,
  validatePostFiles,
  videoExtension,
  videoNeedsCompression,
  videoTargetBitrate,
} from "../index";

const UUID = "3f2b8c1e-1234-4abc-9def-0123456789ab";

describe("postCreateSchema", () => {
  it("trims body and accepts user categories", () => {
    const r = postCreateSchema.parse({ category: "flight", body: "  Lot o świcie \r\n " });
    expect(r.body).toBe("Lot o świcie");
  });
  it("rejects empty, too long and reserved category", () => {
    expect(postCreateSchema.safeParse({ category: "flight", body: "   " }).success).toBe(false);
    expect(postCreateSchema.safeParse({ category: "flight", body: "x".repeat(5001) }).success).toBe(false);
    expect(postCreateSchema.safeParse({ category: "news", body: "ok" }).success).toBe(false);
  });
  it("returns i18n error keys", () => {
    const r = postCreateSchema.safeParse({ category: "flight", body: "" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toBe("post.body.required");
  });
});

describe("commentSchema / reportSchema", () => {
  it("validates comment ids and length", () => {
    expect(commentSchema.safeParse({ postId: UUID, body: "Dzięki" }).success).toBe(true);
    expect(commentSchema.safeParse({ postId: "nope", body: "Dzięki" }).success).toBe(false);
    expect(commentSchema.safeParse({ postId: UUID, body: "x".repeat(2001) }).success).toBe(false);
  });
  it("normalizes empty report details to null", () => {
    const r = reportSchema.parse({ targetType: "post", targetId: UUID, reason: "spam", details: "  " });
    expect(r.details).toBeNull();
    expect(reportSchema.safeParse({ targetType: "user", targetId: UUID, reason: "spam" }).success).toBe(false);
  });
});

describe("media helpers", () => {
  it("scales the longer side down, never up", () => {
    expect(scaleToFit(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(scaleToFit(1080, 1920, 1600)).toEqual({ width: 900, height: 1600 });
    expect(scaleToFit(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
  it("validates file sets against limits", () => {
    const img = { type: "image/jpeg", size: 1000 };
    const vid = { type: "video/mp4", size: 1000 };
    expect(validatePostFiles([img, img, vid])).toBeNull();
    expect(validatePostFiles([img, img, img, img, img])).toBe("media.tooManyImages");
    expect(validatePostFiles([vid, vid])).toBe("media.tooManyVideos");
    expect(validatePostFiles([{ type: "application/pdf", size: 1 }])).toBe("media.type");
    expect(validatePostFiles([{ type: "video/mp4", size: POST_MEDIA_LIMITS.videoMaxInputBytes + 1 }])).toBe("media.videoTooLarge");
    // Duże filmy (np. 300 MB) są przyjmowane — zmniejsza je przeglądarka przed wysyłką.
    expect(validatePostFiles([{ type: "video/mp4", size: 300 * 1024 * 1024 }])).toBeNull();
    expect(validatePostFiles([{ type: "image/png", size: POST_MEDIA_LIMITS.imageMaxInputBytes + 1 }])).toBe("media.imageTooLarge");
  });
  it("builds paths inside the author/post folder", () => {
    expect(postMediaPath("u1", "p1", 2, "webp")).toMatch(/^u1\/p1\/2-\d+\.webp$/);
    expect(videoExtension("video/quicktime")).toBe("mov");
    expect(videoExtension("video/x-msvideo")).toBeNull();
  });
});

describe("video compression", () => {
  it("fits video and audio into the target size", () => {
    // 2 min: (18 MiB * 8 * 0.95) / 120 s − 96 kb/s audio ≈ 1.1 Mb/s
    const b = videoTargetBitrate(120)!;
    expect(b).toBeGreaterThan(1_000_000);
    expect(b).toBeLessThan(1_300_000);
    expect(((b + POST_MEDIA_LIMITS.videoAudioBitrate) * 120) / 8).toBeLessThan(POST_MEDIA_LIMITS.videoTargetBytes);
  });
  it("caps short clips and rejects impossible targets", () => {
    expect(videoTargetBitrate(10)).toBe(POST_MEDIA_LIMITS.videoMaxBitrate);
    expect(videoTargetBitrate(0)).toBeNull();
    expect(videoTargetBitrate(Number.NaN)).toBeNull();
    expect(videoTargetBitrate(3600)).toBeNull();
    expect(videoTargetBitrate(120, POST_MEDIA_LIMITS.videoTargetBytes, false)!).toBeGreaterThan(videoTargetBitrate(120)!);
  });
  it("keeps small low-resolution clips as they are", () => {
    expect(videoNeedsCompression(5 * 1024 * 1024, 1280, 720)).toBe(false);
    expect(videoNeedsCompression(5 * 1024 * 1024, 1920, 1080)).toBe(true);
    expect(videoNeedsCompression(50 * 1024 * 1024, 640, 360)).toBe(true);
  });
});

describe("mentions", () => {
  it("links only known users, not e-mails, URLs or longer names", () => {
    const toks = tokenizeText("Hej @Riqos, a@riqos.pl x.pl/@riqos https://x.pl/@riqos @riqos_2 @obcy (@riqos)", ["riqos"]);
    expect(toks.filter((t) => t.type === "mention").map((t) => t.value)).toEqual(["@Riqos", "@riqos"]);
    expect(toks.map((t) => t.value).join("")).toBe("Hej @Riqos, a@riqos.pl x.pl/@riqos https://x.pl/@riqos @riqos_2 @obcy (@riqos)");
    expect(tokenizeText("@riqos")).toEqual([{ type: "text", value: "@riqos" }]);
  });
  it("finds the name being typed at the caret", () => {
    expect(mentionQuery("Hej @Ri", 7)).toEqual({ start: 4, text: "ri" });
    expect(mentionQuery("@", 1)).toEqual({ start: 0, text: "" });
    expect(mentionQuery("a@ri", 4)).toBeNull();
    expect(mentionQuery("@ri i", 5)).toBeNull();
    expect(mentionQuery("@riqos tak", 3)).toEqual({ start: 0, text: "ri" });
  });
});

describe("search and cursors", () => {
  it("normalizes search queries and escapes LIKE wildcards", () => {
    expect(normalizeUserSearch(" A ")).toBeNull();
    expect(normalizeUserSearch("Pilot_01")).toBe("pilot\\_01");
    expect(normalizeUserSearch("50%")).toBe("50\\%");
    expect(normalizeUserSearch("a,b)")).toBe("a b");
  });
  it("round-trips feed cursors and rejects garbage", () => {
    const c = encodeFeedCursor("2026-12-17T08:00:00.000Z", UUID);
    expect(decodeFeedCursor(c)).toEqual({ publishedAt: "2026-12-17T08:00:00.000Z", id: UUID });
    expect(decodeFeedCursor("x|y")).toBeNull();
    expect(decodeFeedCursor("2026-12-17|'; drop table")).toBeNull();
    expect(decodeFeedCursor(null)).toBeNull();
  });
});

describe("tokenizeText", () => {
  it("links only http(s) URLs and strips trailing punctuation", () => {
    expect(tokenizeText("Zobacz https://example.com/a?b=1. Super")).toEqual([
      { type: "text", value: "Zobacz " },
      { type: "link", value: "https://example.com/a?b=1", href: "https://example.com/a?b=1" },
      { type: "text", value: ". Super" },
    ]);
  });
  it("does not link javascript: or HTML", () => {
    const tokens = tokenizeText('javascript:alert(1) <img src=x onerror="x">');
    expect(tokens).toEqual([{ type: "text", value: 'javascript:alert(1) <img src=x onerror="x">' }]);
  });
});

describe("thumbnails", () => {
  it("needs a thumbnail only for images larger than the thumbnail", () => {
    expect(needsThumbnail(1600, 1200)).toBe(true);
    expect(needsThumbnail(640, 480)).toBe(false);
    expect(needsThumbnail(300, 900)).toBe(true);
  });
  it("scales to 640 px on the longer side", () => {
    expect(thumbnailSize(1600, 1200)).toEqual({ width: 640, height: 480 });
    expect(thumbnailSize(900, 1600)).toEqual({ width: 360, height: 640 });
  });
  it("puts the thumbnail next to the original", () => {
    expect(thumbnailPath("u/b/1-123.webp", "webp")).toBe("u/b/1-123-t.webp");
    expect(thumbnailPath("u/b/1-123.jpg", "webp")).toBe("u/b/1-123-t.webp");
    expect(thumbnailPath("u/b.x/1", "jpg")).toBe("u/b.x/1-t.jpg");
  });
  it("builds srcset only when a thumbnail and dimensions exist", () => {
    expect(imageSrcSet({ fullUrl: "f", thumbUrl: "t", width: 1600, height: 900 })).toBe("t 640w, f 1600w");
    expect(imageSrcSet({ fullUrl: "f", thumbUrl: null, width: 1600, height: 900 })).toBeUndefined();
    expect(imageSrcSet({ fullUrl: "f", thumbUrl: "t", width: null, height: null })).toBeUndefined();
  });
});
