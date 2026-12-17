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
    background_color: "#150f0c",
    theme_color: "#150f0c",
    categories: ["social", "utilities", "education"],
    shortcuts: [
      { name: messages.modules.community.title, url: `/${DEFAULT_LOCALE}/community`, icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: messages.modules.builds.title, url: `/${DEFAULT_LOCALE}/builds`, icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: messages.modules.techlab.title, url: `/${DEFAULT_LOCALE}/techlab`, icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: messages.modules.spots.title, url: `/${DEFAULT_LOCALE}/spots`, icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
