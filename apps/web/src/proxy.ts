import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // Pomija API, pliki Next.js i pliki statyczne (z kropką w nazwie, np. manifest.webmanifest).
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
