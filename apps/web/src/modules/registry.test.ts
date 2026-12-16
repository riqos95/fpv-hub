import { describe, expect, it } from "vitest";
import { getNavModules, isActivePath, MODULES } from "./registry";
import pl from "../../messages/pl.json";

describe("module registry", () => {
  it("has unique ids and hrefs", () => {
    expect(new Set(MODULES.map((m) => m.id)).size).toBe(MODULES.length);
    expect(new Set(MODULES.map((m) => m.href)).size).toBe(MODULES.length);
  });
  it("keeps at most 4 primary mobile items (5th slot is 'More')", () => {
    expect(MODULES.filter((m) => m.mobilePrimary).length).toBeLessThanOrEqual(4);
  });
  it("hides staff and authenticated modules from anonymous users", () => {
    const ids = getNavModules({ isAuthenticated: false, isStaff: false }).map((m) => m.id);
    expect(ids).not.toContain("admin");
    expect(ids).not.toContain("profile");
  });
  it("has translations for every module", () => {
    for (const m of MODULES) {
      expect(pl.modules[m.id].title).toBeTruthy();
      expect(pl.modules[m.id].description).toBeTruthy();
    }
  });
  it("matches active paths", () => {
    expect(isActivePath("/", "/")).toBe(true);
    expect(isActivePath("/builds", "/")).toBe(false);
    expect(isActivePath("/builds/123", "/builds")).toBe(true);
    expect(isActivePath("/buildsx", "/builds")).toBe(false);
  });
});
