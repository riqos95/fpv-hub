import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RANK_DAILY_LIMITS, RANK_POINTS, RANKS } from "../../../packages/core/src/constants/ranks";
import { createTestUser, deleteTestUsers, managementAvailable, sql, type TestUser } from "../helpers/management";

/** Rangi na prawdziwym projekcie: progi zgodne z bazą i nikt nie dopisze sobie punktów. */
const url = process.env.SUPABASE_TEST_URL;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
const TAG = "rnk";

describe.skipIf(!url || !anonKey || !managementAvailable)("Supabase API: ranks", () => {
  let user: TestUser;
  beforeAll(async () => {
    user = await createTestUser(TAG);
  });
  afterAll(async () => {
    await deleteTestUsers(TAG);
  });

  it("database thresholds and values match packages/core", async () => {
    const checks = RANKS.flatMap((r, level) => [`private.rank_level(${r.min}) = ${level}`, ...(level ? [`private.rank_level(${r.min - 1}) = ${level - 1}`] : [])]);
    expect(await sql(`select ${checks.join(" and ")} as ok`)).toEqual([{ ok: true }]);
    const [f] = await sql<{ src: string }>(`select prosrc as src from pg_proc where proname = 'activity_points'`);
    const src = f!.src;
    expect(src).toContain(`published_at as at, ${RANK_POINTS.post} as pts from public.posts`);
    expect(src).toContain(`created_at, ${RANK_POINTS.comment} from public.comments`);
    expect(src).toContain(`published_at, ${RANK_POINTS.build} from public.builds`);
    expect(src).toContain(`created_at, ${RANK_POINTS.spot} from public.spots`);
    expect(src).toContain(`r.created_at as at, ${RANK_POINTS.reaction} as pts`);
    expect(src).toContain(`r.created_at, ${RANK_POINTS.highRating}\n`);
    expect(src).toContain(`least(sum(pts), ${RANK_DAILY_LIMITS.own}) as pts from own`);
    expect(src).toContain(`least(sum(pts), ${RANK_DAILY_LIMITS.received}) from received`);
  });

  it("a user cannot set own points", async () => {
    const client = createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });
    await client.auth.signInWithPassword({ email: user.email, password: user.password });
    const res = await client.from("profiles").update({ points: 9999 }).eq("id", user.id);
    expect(res.error?.code).toBe("42501");
    expect((await client.from("profiles").select("points").eq("id", user.id).single()).data).toEqual({ points: 0 });
    await client.auth.signOut();
  });
});
