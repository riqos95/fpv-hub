import { describe, expect, it } from "vitest";
import {
  fieldErrors,
  profileUpdateSchema,
  safeRedirectPath,
  signInSchema,
  signUpSchema,
  totpCodeSchema,
  usernameSchema,
} from "./auth";

const validSignUp = {
  username: "Pilot_One",
  email: " Pilot@Example.com ",
  password: "abcdef1234",
  passwordConfirm: "abcdef1234",
  acceptTerms: true,
};

describe("usernameSchema", () => {
  it("normalizes to lowercase and accepts valid names", () => {
    expect(usernameSchema.parse("  FPV_Pilot ")).toBe("fpv_pilot");
  });
  it.each(["ab", "a".repeat(25), "with space", "zażółć", "dash-name", "<script>"])("rejects %s", (v) => {
    expect(usernameSchema.safeParse(v).success).toBe(false);
  });
});

describe("signUpSchema", () => {
  it("accepts and normalizes valid input", () => {
    const r = signUpSchema.parse(validSignUp);
    expect(r.email).toBe("pilot@example.com");
    expect(r.username).toBe("pilot_one");
  });
  it("requires matching passwords", () => {
    const r = signUpSchema.safeParse({ ...validSignUp, passwordConfirm: "different123" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).passwordConfirm).toBe("password.mismatch");
  });
  it("enforces password strength", () => {
    const short = signUpSchema.safeParse({ ...validSignUp, password: "a1", passwordConfirm: "a1" });
    const noDigit = signUpSchema.safeParse({ ...validSignUp, password: "abcdefghijk", passwordConfirm: "abcdefghijk" });
    expect(short.success || noDigit.success).toBe(false);
    if (!short.success) expect(fieldErrors(short.error).password).toBe("password.tooShort");
    if (!noDigit.success) expect(fieldErrors(noDigit.error).password).toBe("password.needsDigit");
  });
  it("requires terms acceptance", () => {
    const r = signUpSchema.safeParse({ ...validSignUp, acceptTerms: false });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).acceptTerms).toBe("terms.required");
  });
  it("rejects invalid email", () => {
    const r = signUpSchema.safeParse({ ...validSignUp, email: "not-an-email" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).email).toBe("email.invalid");
  });
});

describe("signInSchema", () => {
  it("requires a password", () => {
    expect(signInSchema.safeParse({ email: "a@b.pl", password: "" }).success).toBe(false);
  });
});

describe("totpCodeSchema", () => {
  it("accepts exactly 6 digits", () => {
    expect(totpCodeSchema.parse(" 123456 ")).toBe("123456");
    expect(totpCodeSchema.safeParse("12345").success).toBe(false);
    expect(totpCodeSchema.safeParse("12345a").success).toBe(false);
  });
});

describe("profileUpdateSchema", () => {
  it("turns empty strings into null", () => {
    const r = profileUpdateSchema.parse({
      username: "pilot",
      displayName: "",
      bio: "  ",
      location: "Kraków",
      experienceLevel: "",
      favoriteStyle: "freestyle",
    });
    expect(r).toMatchObject({ displayName: null, bio: null, location: "Kraków", experienceLevel: null, favoriteStyle: "freestyle" });
  });
  it("rejects too long bio and unknown enum values", () => {
    expect(profileUpdateSchema.safeParse({ username: "pilot", bio: "x".repeat(501) }).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ username: "pilot", experienceLevel: "god" }).success).toBe(false);
  });
});

describe("safeRedirectPath", () => {
  it("allows relative app paths", () => {
    expect(safeRedirectPath("/settings/profile")).toBe("/settings/profile");
  });
  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "/a\r\nSet-Cookie: x", undefined, 42])(
    "blocks %s",
    (v) => {
      expect(safeRedirectPath(v)).toBe("/");
    },
  );
});
