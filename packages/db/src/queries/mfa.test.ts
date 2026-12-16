import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { verifyTotp } from "./mfa";

function fakeClient(results: Array<{ code: string } | null>) {
  let calls = 0;
  const client = {
    auth: {
      mfa: {
        challengeAndVerify: async () => {
          const r = results[Math.min(calls++, results.length - 1)];
          return { data: r ? null : {}, error: r ? { ...r, message: r.code, status: 422 } : null };
        },
      },
    },
  } as unknown as SupabaseClient;
  return { client, calls: () => calls };
}

describe("verifyTotp", () => {
  it("retries on IP mismatch and succeeds", async () => {
    const f = fakeClient([{ code: "mfa_ip_address_mismatch" }, null]);
    expect((await verifyTotp(f.client, "f", "123456")).error).toBeNull();
    expect(f.calls()).toBe(2);
  });
  it("does not retry a wrong code", async () => {
    const f = fakeClient([{ code: "mfa_verification_failed" }]);
    expect((await verifyTotp(f.client, "f", "000000")).error?.code).toBe("mfa_verification_failed");
    expect(f.calls()).toBe(1);
  });
  it("gives up after the attempt limit", async () => {
    const f = fakeClient([{ code: "mfa_ip_address_mismatch" }]);
    expect((await verifyTotp(f.client, "f", "123456", 3)).error?.code).toBe("mfa_ip_address_mismatch");
    expect(f.calls()).toBe(3);
  });
});
