"use server";

import {
  emailSchema,
  fieldErrors,
  resetPasswordSchema,
  safeRedirectPath,
  signInSchema,
  signUpSchema,
  totpCodeSchema,
} from "@fpv/core";
import { verifyTotp } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getSiteUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { mapAuthError } from "./errors";
import { type FormState, str } from "./form-state";

async function ctx() {
  const locale = (await getLocale()) as Locale;
  const supabase = await createClient();
  return { locale, supabase };
}

const notConfigured: FormState = { status: "error", formError: "auth.errors.notConfigured" };

/** Ścieżka powrotu: tylko względna, bez prefiksu języka (dodaje go redirect next-intl). */
function nextPath(form: FormData): string {
  return safeRedirectPath(str(form, "next"), "/");
}

export async function signInAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { locale, supabase } = await ctx();
  if (!supabase) return notConfigured;

  const parsed = signInSchema.safeParse({ email: str(form, "email"), password: str(form, "password") });
  const values = { email: str(form, "email") };
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { status: "error", formError: `auth.errors.${mapAuthError(error)}`, values };

  const next = nextPath(form);
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    redirect({ href: { pathname: "/auth/mfa", query: { next } }, locale });
  }
  redirect({ href: next, locale });
  return { status: "idle" };
}

export async function signUpAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { locale, supabase } = await ctx();
  if (!supabase) return notConfigured;

  const raw = {
    username: str(form, "username"),
    email: str(form, "email"),
    password: str(form, "password"),
    passwordConfirm: str(form, "passwordConfirm"),
    acceptTerms: form.get("acceptTerms") === "on",
  };
  const values = { username: raw.username, email: raw.email };
  const parsed = signUpSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };

  // Nazwa zajęta? (profile są publiczne; ostateczną unikalność i tak gwarantuje baza)
  const { data: taken } = await supabase.from("profiles").select("id").eq("username", parsed.data.username).maybeSingle();
  if (taken) return { status: "error", fieldErrors: { username: "username.taken" }, values };

  const callback = `${getSiteUrl()}/${locale}/auth/callback?next=${encodeURIComponent("/")}`;
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { emailRedirectTo: callback, data: { username: parsed.data.username } },
  });
  if (error) return { status: "error", formError: `auth.errors.${mapAuthError(error)}`, values };

  // Potwierdzenia e-mail wyłączone → sesja od razu.
  // Strona główna z kartą „Zacznij tutaj” (do pominięcia), a nie formularz profilu: mniej osób rezygnuje na starcie.
  if (data.session) redirect({ href: "/", locale });
  // Ten sam komunikat niezależnie od tego, czy e-mail istniał (ochrona przed enumeracją kont).
  return { status: "success", message: "auth.register.checkEmail" };
}

export async function verifyMfaAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { locale, supabase } = await ctx();
  if (!supabase) return notConfigured;

  const parsed = totpCodeSchema.safeParse(str(form, "code"));
  if (!parsed.success) return { status: "error", fieldErrors: { code: "totp.invalid" } };

  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
  if (listError) return { status: "error", formError: `auth.errors.${mapAuthError(listError)}` };
  const factor = factors.totp.find((f) => f.status === "verified");
  if (!factor) return { status: "error", formError: "auth.errors.mfaFailed" };

  const { error } = await verifyTotp(supabase, factor.id, parsed.data);
  if (error?.code === "mfa_ip_address_mismatch") return { status: "error", formError: "auth.errors.mfaNetworkChanged" };
  if (error) return { status: "error", fieldErrors: { code: "totp.wrong" } };

  redirect({ href: nextPath(form), locale });
  return { status: "idle" };
}

export async function forgotPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { locale, supabase } = await ctx();
  if (!supabase) return notConfigured;

  const parsed = emailSchema.safeParse(str(form, "email"));
  if (!parsed.success) return { status: "error", fieldErrors: { email: "email.invalid" }, values: { email: str(form, "email") } };

  const redirectTo = `${getSiteUrl()}/${locale}/auth/callback?next=${encodeURIComponent("/auth/reset-password")}`;
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo });
  if (error && mapAuthError(error) === "rateLimited") return { status: "error", formError: "auth.errors.rateLimited" };
  // Zawsze ten sam komunikat (bez ujawniania, czy konto istnieje).
  return { status: "success", message: "auth.forgot.sent" };
}

export async function resetPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const { locale, supabase } = await ctx();
  if (!supabase) return notConfigured;

  const parsed = resetPasswordSchema.safeParse({ password: str(form, "password"), passwordConfirm: str(form, "passwordConfirm") });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error) };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { status: "error", formError: `auth.errors.${mapAuthError(error)}` };

  redirect({ href: { pathname: "/settings/security", query: { passwordChanged: "1" } }, locale });
  return { status: "idle" };
}

/** Wylogowanie bez przekierowania: klient sam czyści stan i przechodzi na stronę główną. */
export async function signOutOnServer(): Promise<void> {
  const { supabase } = await ctx();
  if (supabase) await supabase.auth.signOut();
}

/** Wariant dla formularza bez JavaScriptu: wylogowuje i przekierowuje. */
export async function signOutAction(): Promise<void> {
  const { locale, supabase } = await ctx();
  if (supabase) await supabase.auth.signOut();
  redirect({ href: "/", locale });
}
