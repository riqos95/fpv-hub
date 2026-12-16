import { describe, expect, it } from "vitest";
import { mapAuthError } from "./errors";

describe("mapAuthError", () => {
  it("maps known Supabase codes", () => {
    expect(mapAuthError({ code: "invalid_credentials" })).toBe("invalidCredentials");
    expect(mapAuthError({ code: "user_not_found" })).toBe("invalidCredentials");
    expect(mapAuthError({ code: "over_email_send_rate_limit" })).toBe("rateLimited");
    expect(mapAuthError({ code: "mfa_verification_failed" })).toBe("mfaFailed");
    expect(mapAuthError({ code: "mfa_ip_address_mismatch" })).toBe("mfaNetworkChanged");
  });
  it("falls back to rate limit on HTTP 429 and unknown otherwise", () => {
    expect(mapAuthError({ status: 429 })).toBe("rateLimited");
    expect(mapAuthError({ code: "something_new" })).toBe("unknown");
    expect(mapAuthError(null)).toBe("unknown");
  });
});
