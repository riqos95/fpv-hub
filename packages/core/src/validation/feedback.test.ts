import { describe, expect, it } from "vitest";
import { feedbackSchema, sanitizeFeedbackPath } from "./feedback";

describe("feedback validation", () => {
  it("accepts a trimmed body and a known kind", () => {
    const r = feedbackSchema.parse({ kind: "idea", body: "  Dodajcie tryb ciemny ", pagePath: "/pl/builds?x=1#a" });
    expect(r).toEqual({ kind: "idea", body: "Dodajcie tryb ciemny", pagePath: "/pl/builds" });
  });

  it("rejects bad kind and too short or too long text", () => {
    expect(feedbackSchema.safeParse({ kind: "spam", body: "treść uwagi" }).success).toBe(false);
    expect(feedbackSchema.safeParse({ kind: "bug", body: "  ab  " }).error?.issues[0]?.message).toBe("feedback.bodyShort");
    expect(feedbackSchema.safeParse({ kind: "bug", body: "a".repeat(2001) }).error?.issues[0]?.message).toBe("feedback.bodyLong");
  });

  it("keeps only same-site relative paths", () => {
    expect(sanitizeFeedbackPath("/pl/spots/new")).toBe("/pl/spots/new");
    expect(sanitizeFeedbackPath("https://evil.example/")).toBeNull();
    expect(sanitizeFeedbackPath("//evil.example")).toBeNull();
    expect(sanitizeFeedbackPath('/a"><script>')).toBeNull();
    expect(sanitizeFeedbackPath(`/${"a".repeat(250)}`)).toBeNull();
    expect(sanitizeFeedbackPath(42)).toBeNull();
    expect(feedbackSchema.parse({ kind: "other", body: "bez strony" }).pagePath).toBeNull();
  });
});
