import { describe, expect, it } from "vitest";
import { backupPath, classifyOutage, createOutageMonitor } from "./outage";

describe("outage", () => {
  it("only a suspended or unreachable database is an outage", () => {
    expect(classifyOutage(402)).toBe("quota");
    for (const s of [null, 500, 503, 522, 540]) expect(classifyOutage(s)).toBe("down");
    for (const s of [200, 401, 403, 404, 429]) expect(classifyOutage(s)).toBeNull();
  });

  it("maps pages to the saved copy", () => {
    expect(backupPath("/")).toEqual({ path: "/backup", status: 200 });
    expect(backupPath("/techlab")).toBeNull();
    expect(backupPath("/knowledge")).toEqual({ path: "/backup/knowledge", status: 200 });
    expect(backupPath("/knowledge/betaflight-pierwsza-konfiguracja")?.path).toBe("/backup/knowledge/betaflight-pierwsza-konfiguracja");
    expect(backupPath("/components/572794b1-f929-4c02-af72-7bf03a9e0ad7")?.status).toBe(200);
    for (const p of ["/knowledge/new", "/knowledge/a-b/edit", "/components/submit", "/community", "/auth/login", "/messages/x", "/admin", "/builds"])
      expect(backupPath(p), p).toEqual({ path: "/backup", status: 503 });
  });

  it("ignores a single failure, notices an outage and the recovery", async () => {
    let time = 0;
    const answers: (number | null)[] = [null, 200, 402, 200];
    const monitor = createOutageMonitor(async () => answers.shift()!, () => time);
    const pending: Promise<void>[] = [];
    const get = () => monitor((p) => void pending.push(p));
    expect(await get()).toBeNull();
    time = 30_000;
    expect(await get()).toBeNull();
    expect(pending).toHaveLength(0);
    time = 61_000;
    await get();
    await Promise.all(pending);
    expect(await get()).toBe("quota");
    time = 82_000;
    await get();
    await Promise.all(pending);
    expect(await get()).toBeNull();
    time = 1_000_000;
    answers.push(402);
    expect(await get()).toBe("quota");
  });
});
