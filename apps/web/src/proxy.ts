import createMiddleware from "next-intl/middleware";
import { type NextFetchEvent, type NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { type Outage, backupPath, createOutageMonitor, supabaseProbe } from "./lib/outage";
import { getSupabaseEnv } from "./lib/supabase/env";
import { refreshSession } from "./lib/supabase/proxy";

const intl = createMiddleware(routing);
const env = getSupabaseEnv();
const outageNow = env ? createOutageMonitor(supabaseProbe(env)) : null;

export default async function proxy(request: NextRequest, event: NextFetchEvent) {
  const response = intl(request);
  // Przekierowanie na adres z językiem: stan bazy sprawdzi następne żądanie.
  if (response.headers.has("location")) return response;

  const [, locale = "", ...rest] = request.nextUrl.pathname.split("/");
  const path = `/${rest.join("/")}`;
  const outage = outageNow ? await outageNow((p) => event.waitUntil(p)) : null;
  if (outage) return backupResponse(request, response, outage, locale, path);
  // Kopia jest tylko na czas awarii.
  if (rest[0] === "backup") return NextResponse.redirect(new URL(`/${locale}/${rest.slice(1).join("/")}`.replace(/\/$/, ""), request.url));
  return refreshSession(request, response);
}

/** Sesji nie ruszamy: nieudane odświeżenie skasowałoby ciasteczka i wylogowało ludzi na czas po awarii. */
function backupResponse(request: NextRequest, response: NextResponse, outage: NonNullable<Outage>, locale: string, path: string) {
  if (request.method !== "GET" && request.method !== "HEAD") return response;
  const headers = new Headers(request.headers);
  // Strony widzą gościa, więc nie czekają na niedziałające logowanie. Ciasteczka w przeglądarce zostają.
  const cookies = request.cookies.getAll().filter((c) => !c.name.startsWith("sb-"));
  headers.set("cookie", cookies.map((c) => `${c.name}=${c.value}`).join("; "));
  headers.set("x-next-intl-locale", locale);
  headers.set("x-fpv-outage", outage);
  const target = backupPath(path);
  if (!target) return NextResponse.next({ request: { headers } });
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${target.path}`;
  // Nawigacja wewnątrz aplikacji (RSC) wymaga 200.
  const status = request.headers.has("rsc") ? 200 : target.status;
  return NextResponse.rewrite(url, { request: { headers }, status, headers: { "Cache-Control": "no-store", ...(status === 503 ? { "Retry-After": "3600" } : {}) } });
}

export const config = {
  // Pomija API, pliki Next.js i pliki statyczne (z kropką w nazwie, np. manifest.webmanifest).
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
