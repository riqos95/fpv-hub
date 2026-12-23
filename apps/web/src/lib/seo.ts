import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

/** Publiczne strony stałe zgłaszane wyszukiwarkom; klucz = tytuł w messages `seo.*`. */
export const SEO_PAGES = {
  home: "",
  builds: "/builds",
  components: "/components",
  knowledge: "/knowledge",
  techlab: "/techlab",
  community: "/community",
  spots: "/spots",
  quiz: "/quiz",
  cheatsheet: "/cheatsheet",
  checklist: "/checklist",
  install: "/install",
} as const;
export type SeoPage = keyof typeof SEO_PAGES;

/** Działy bez wartości w wyszukiwarce: logowanie, prywatne, formularze. */
export const PRIVATE_PATHS = ["/admin", "/auth", "/messages", "/settings", "/profile", "/feedback", "/community/notifications", "/community/saved", "/*/new", "/*/edit", "/*/submit", "/*/quick", "/*/compare"];

/** Adres główny strony: warianty z filtrami (?q=, ?page=) nie konkurują w wynikach z tą samą treścią. */
export async function canonical(path: string): Promise<Pick<Metadata, "alternates">> {
  return { alternates: { canonical: `/${await getLocale()}${path}` } };
}

/** Tytuł pod wyszukiwarkę (opisowy); nagłówek na stronie i podgląd linku zostają krótkie. */
export async function withSeo(page: SeoPage, meta: Metadata): Promise<Metadata> {
  const t = await getTranslations("seo");
  const title = t(page);
  return { ...meta, ...(await canonical(SEO_PAGES[page])), title: page === "home" ? { absolute: title } : title };
}
