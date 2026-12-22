import { describe, expect, it } from "vitest";
import { managementAvailable, sql } from "../helpers/management";

/** Odwiedziny przez bezpośrednie API: gość tylko zgłasza wejście (test udaje robota, więc nic nie dolicza). */
const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;

describe.skipIf(!url || !anonKey || !managementAvailable)("Supabase API: visits", () => {
  const rpc = (name: string, body: object) =>
    fetch(`${url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: anonKey!, "Content-Type": "application/json", "User-Agent": "fpvtest-bot" },
      body: JSON.stringify(body),
    });

  it("guest reports a visit but cannot read the numbers", async () => {
    expect((await rpc("track_visit", { p_path: "/fpvtest" })).status).toBe(204);
    expect([401, 403]).toContain((await rpc("admin_visit_stats", {})).status);
    expect(await sql(`select has_table_privilege('anon', 'private.visit_seen', 'select') or has_table_privilege('authenticated', 'private.visit_days', 'select') as open`)).toEqual([{ open: false }]);
  });
});
