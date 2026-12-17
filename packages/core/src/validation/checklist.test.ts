import { describe, expect, it } from "vitest";
import {
  CHECKLIST_LIMITS,
  DEFAULT_CHECKLIST,
  checklistItemSchema,
  checklistProgress,
  customItemKey,
  defaultItemKey,
  parseChecklistState,
  toggleChecklistItem,
} from "./checklist";

const HOUR = 3_600_000;
const NOW = 1_800_000_000_000;

describe("checklistItemSchema", () => {
  it("trims and accepts a valid item", () => {
    expect(checklistItemSchema.parse({ section: "pack", label: "  Gogle  " })).toEqual({ section: "pack", label: "Gogle" });
  });
  it("rejects blank, too long and unknown section", () => {
    expect(checklistItemSchema.safeParse({ section: "pack", label: "   " }).success).toBe(false);
    expect(checklistItemSchema.safeParse({ section: "pack", label: "a".repeat(CHECKLIST_LIMITS.labelMax + 1) }).success).toBe(false);
    expect(checklistItemSchema.safeParse({ section: "kitchen", label: "x" }).success).toBe(false);
  });
});

describe("checklist state", () => {
  it("toggles items and starts the flight on first check", () => {
    let s = toggleChecklistItem({ checked: [], startedAt: null }, "d:pack.batteries", NOW);
    expect(s).toEqual({ checked: ["d:pack.batteries"], startedAt: NOW });
    s = toggleChecklistItem(s, "c:abc", NOW + 1000);
    expect(s.startedAt).toBe(NOW);
    s = toggleChecklistItem(s, "d:pack.batteries", NOW + 2000);
    expect(s.checked).toEqual(["c:abc"]);
    expect(toggleChecklistItem(s, "c:abc", NOW)).toEqual({ checked: [], startedAt: null });
  });

  it("restores fresh state and drops stale, future or broken state", () => {
    const fresh = JSON.stringify({ checked: ["a", "a", "b"], startedAt: NOW - HOUR });
    expect(parseChecklistState(fresh, NOW)).toEqual({ checked: ["a", "b"], startedAt: NOW - HOUR });
    const stale = JSON.stringify({ checked: ["a"], startedAt: NOW - (CHECKLIST_LIMITS.stateTtlHours + 1) * HOUR });
    expect(parseChecklistState(stale, NOW).checked).toEqual([]);
    expect(parseChecklistState(JSON.stringify({ checked: ["a"], startedAt: NOW + HOUR }), NOW).checked).toEqual([]);
    expect(parseChecklistState("{nope", NOW).checked).toEqual([]);
    expect(parseChecklistState(JSON.stringify({ checked: "a" }), NOW).checked).toEqual([]);
    expect(parseChecklistState(null, NOW).checked).toEqual([]);
  });

  it("counts progress only for existing items", () => {
    const keys = DEFAULT_CHECKLIST.pack.map((id) => defaultItemKey("pack", id));
    expect(checklistProgress(keys, [keys[0]!, "c:deleted"])).toEqual({ done: 1, total: keys.length, complete: false });
    expect(checklistProgress(keys, keys).complete).toBe(true);
    expect(checklistProgress([], []).complete).toBe(false);
    expect(customItemKey("x")).toBe("c:x");
  });
});
