import { safeRedirectPath } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export type AuthPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function readNext(searchParams: AuthPageProps["searchParams"]): Promise<string> {
  const sp = await searchParams;
  const next = Array.isArray(sp.next) ? sp.next[0] : sp.next;
  return safeRedirectPath(next, "/");
}

export async function NotConfigured() {
  const t = await getTranslations("auth.errors");
  if (isSupabaseConfigured()) return null;
  return <Alert variant="warning">{t("notConfigured")}</Alert>;
}

export function authMetadata(key: "login" | "register" | "mfa" | "forgot" | "reset") {
  return async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => {
    const { locale } = await params;
    const t = await getTranslations({ locale: locale as Locale, namespace: "auth" });
    return { title: t(`${key}.title`), robots: { index: false } };
  };
}
