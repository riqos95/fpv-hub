import type { MetadataRoute } from "next";
import { PRIVATE_PATHS } from "@/lib/seo";
import { getSiteUrl } from "@/lib/supabase/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/_next/"],
      // Adresy z filtrami (?…) pomijamy: oszczędza zapytania do bazy, a wszystkie treści są w mapie strony.
      disallow: ["/api/", "/*?", ...PRIVATE_PATHS.map((p) => `/*${p}`)],
    },
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
