import { safeRedirectPath } from "@fpv/core";
import { hasLocale } from "next-intl";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/server";

/**
 * Powrót z linku e-mail (potwierdzenie konta, reset hasła): wymiana kodu PKCE na sesję.
 * Przekierowanie wyłącznie na ścieżki względne w obrębie aplikacji.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = hasLocale(routing.locales, raw) ? raw : routing.defaultLocale;
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeRedirectPath(url.searchParams.get("next"), "/");
  const to = (path: string) => NextResponse.redirect(new URL(`/${locale}${path === "/" ? "" : path}`, url.origin));

  const supabase = await createClient();
  if (!supabase || !code) return to("/auth/login?error=callback");

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return to("/auth/login?error=callback");

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    return to(`/auth/mfa?next=${encodeURIComponent(next)}`);
  }
  return to(next);
}
