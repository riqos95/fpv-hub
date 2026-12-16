import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { refreshSession } from "./lib/supabase/proxy";

const intl = createMiddleware(routing);

export default async function proxy(request: NextRequest) {
  const response = intl(request);
  return refreshSession(request, response);
}

export const config = {
  // Pomija API, pliki Next.js i pliki statyczne (z kropką w nazwie, np. manifest.webmanifest).
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
