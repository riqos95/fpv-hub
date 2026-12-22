import { describe, expect, it } from "vitest";
import { postMediaUrl, threadComments, type CommentWithAuthor } from "./community";

const c = (id: string, parent_id: string | null): CommentWithAuthor => ({
  id,
  parent_id,
  post_id: "p",
  build_id: null,
  article_id: null,
  spot_id: null,
  author_id: "a",
  body: id,
  edited_at: null,
  mentions: [],
  hidden_at: null,
  created_at: "2026-12-17T00:00:00Z",
  author: null,
});

describe("threadComments", () => {
  it("groups replies under root comments in order", () => {
    const t = threadComments([c("1", null), c("2", "1"), c("3", null), c("4", "1")]);
    expect(t.map((x) => [x.comment.id, x.replies.map((r) => r.id)])).toEqual([
      ["1", ["2", "4"]],
      ["3", []],
    ]);
  });
});

describe("postMediaUrl", () => {
  it("builds an encoded public URL", () => {
    expect(postMediaUrl("https://x.supabase.co/", "u/p/0 a.webp")).toBe(
      "https://x.supabase.co/storage/v1/object/public/post-media/u/p/0%20a.webp",
    );
  });
});
