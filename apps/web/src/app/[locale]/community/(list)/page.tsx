import { withSeo } from "@/lib/seo";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { CommunityFeedPage } from "@/modules/community/feed-page";
import { ModulePlaceholderPage } from "@/modules/shared/module-placeholder";

// Zależy od sesji (reakcje, zapisane, zakładka „Obserwowani”).
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("community");
  return withSeo("community", { title: t("title"), description: t("subtitle") });
}

export default async function Page({ params, searchParams }: PageProps<"/[locale]/community">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  if (!isSupabaseConfigured()) return <ModulePlaceholderPage id="community" params={params} />;
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return (
    <CommunityFeedPage
      searchParams={{ tab: one(sp.tab), cat: one(sp.cat), sort: one(sp.sort), cursor: one(sp.cursor), page: one(sp.page) }}
    />
  );
}
