import { describe, expect, it } from "vitest";
import { communityErrorKey } from "./errors";

describe("communityErrorKey", () => {
  it("maps database error codes to messages", () => {
    expect(communityErrorKey({ code: "P0429" })).toBe("community.errors.rateLimited");
    expect(communityErrorKey({ code: "42501" })).toBe("community.errors.notAllowed");
    expect(communityErrorKey({ code: "23505" }, "community.errors.duplicateReport")).toBe("community.errors.duplicateReport");
    expect(communityErrorKey({ code: "XX000" })).toBe("community.errors.generic");
    expect(communityErrorKey(null)).toBe("community.errors.generic");
  });
});
