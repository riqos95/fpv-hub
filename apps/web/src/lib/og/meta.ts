import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

/**
 * Tytuł i opis strony razem z ich odpowiednikami w podglądzie linku.
 * Next.js zastępuje (a nie łączy) obiekt openGraph rodzica, dlatego powtarzamy tu typ, nazwę serwisu i język;
 * obrazek dokłada plik opengraph-image.tsx najbliższej trasy.
 */
export async function pageMeta({
  title,
  description,
  defaultImage = false,
}: {
  title: string;
  description?: string | null;
  /**
   * Strona bez własnego opengraph-image.tsx: dołącz ogólną kartę serwisu.
   * (Obrazek podany tutaj wygrywa z plikiem trasy, więc nie ustawiamy go stronom, które mają własny.)
   */
  defaultImage?: boolean;
}): Promise<Metadata> {
  const [t, locale] = await Promise.all([getTranslations("app"), getLocale()]);
  const desc = description?.trim() ? description.trim().slice(0, 200) : undefined;
  return {
    title,
    description: desc,
    openGraph: {
      type: "website",
      siteName: t("name"),
      locale: ogLocale(locale),
      title,
      description: desc,
      ...(defaultImage && { images: [{ url: `/${locale}/opengraph-image`, width: 1200, height: 630, alt: t("name") }] }),
    },
    twitter: { card: "summary_large_image", title, description: desc, ...(defaultImage && { images: [`/${locale}/opengraph-image`] }) },
  };
}

export function ogLocale(locale: string): string {
  return locale === "pl" ? "pl_PL" : "en_GB";
}
