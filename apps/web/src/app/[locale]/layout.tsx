import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { AppShell } from "@/components/layout/app-shell";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import { sharedMessages } from "@/i18n/client-messages";
import { routing } from "@/i18n/routing";
import { ogLocale } from "@/lib/og/meta";
import { getSiteUrl, getSupabaseEnv } from "@/lib/supabase/env";

// Figtree: zaokrąglony, przyjazny krój z polskimi znakami; pliki serwowane z własnej domeny (next/font).
const bodyFont = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "app" });
  return {
    metadataBase: new URL(getSiteUrl()),
    title: { default: t("name"), template: `%s · ${t("name")}` },
    description: t("description"),
    // Podglądy linków (Messenger, Discord, Facebook, X). Obrazki: pliki opengraph-image.tsx w trasach.
    openGraph: {
      type: "website",
      siteName: t("name"),
      locale: ogLocale(locale),
      title: t("name"),
      description: t("description"),
    },
    twitter: { card: "summary_large_image" },
    applicationName: t("name"),
    appleWebApp: { capable: true, title: t("name"), statusBarStyle: "black-translucent" },
    icons: {
      icon: [{ url: "/icons/favicon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192" }],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
    formatDetection: { telephone: false },
    verification: {
      google: "7vhKKBC1sY59RtqQVsqxm-ghkiIjvZjJlX_9zB7g31g",
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#150f0c",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Zdjęcia i API są na domenie Supabase: wcześniejsze połączenie (DNS+TLS) skraca LCP.
  const supabase = getSupabaseEnv();
  const supabaseOrigin = supabase ? new URL(supabase.url).origin : null;

  return (
    <html lang={locale} className={bodyFont.variable}>
      <head>{supabaseOrigin && <link rel="preconnect" href={supabaseOrigin} />}</head>
      <body>
        <NextIntlClientProvider messages={sharedMessages(await getMessages())}>
          <AppShell>{children}</AppShell>
          <ServiceWorkerRegister />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
