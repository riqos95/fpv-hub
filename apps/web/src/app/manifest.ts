import type { MetadataRoute } from "next";
import { DEFAULT_LOCALE } from "@fpv/i18n";
import messages from "../../messages/pl.json";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: messages.app.name,
    short_name: messages.app.name,
    description: messages.app.description,
    lang: DEFAULT_LOCALE,
    start_url: `/${DEFAULT_LOCALE}`,
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0d0e11",
    theme_color: "#0d0e11",
    categories: ["social", "utilities", "education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
