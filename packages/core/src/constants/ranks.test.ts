import { describe, expect, it } from "vitest";
import { RANKS, rankFromDetail, rankProgress } from "./ranks";

describe("ranks", () => {
  it("start at zero and grow", () => {
    expect(RANKS[0].min).toBe(0);
    for (let i = 1; i < RANKS.length; i++) expect(RANKS[i]!.min).toBeGreaterThan(RANKS[i - 1]!.min);
  });
  it("change exactly at the threshold", () => {
    expect(rankProgress(19)).toEqual({ level: 0, key: "recruit", next: { key: "airman", missing: 1 }, percent: 95 });
    expect(rankProgress(20)).toMatchObject({ level: 1, key: "airman", next: { key: "corporal", missing: 40 }, percent: 0 });
    expect(rankProgress(8000)).toEqual({ level: 9, key: "general", next: null, percent: 100 });
    expect(rankProgress(Number.NaN).key).toBe("recruit");
  });
  it("read the rank from a notification", () => {
    expect(rankFromDetail("rank_2")).toBe("corporal");
    expect(rankFromDetail("post")).toBe("recruit");
    expect(rankFromDetail(null)).toBe("recruit");
  });
});
