import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link, redirect } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { QuickBuildForm } from "@/modules/builds/quick-build-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("builds.quick");
  return { title: t("title"), robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/builds/quick">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  if (!getSupabaseEnv()) notFound();
  const { user } = await getCurrentUser();
  if (!user) redirect({ href: { pathname: "/auth/login", query: { next: "/builds/quick" } }, locale: locale as Locale });
  const t = await getTranslations("builds.quick");
  return (
    <div className="animate-fade-up mx-auto max-w-xl space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("text")}</p>
      </header>
      <QuickBuildForm />
      <p className="text-sm text-muted-foreground">
        {t("fullQuestion")}{" "}
        <Link href="/builds/new" className="font-medium text-accent hover:underline">
          {t("fullLink")}
        </Link>
      </p>
    </div>
  );
}
