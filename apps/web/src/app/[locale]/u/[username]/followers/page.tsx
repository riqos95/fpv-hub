import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FollowListPage } from "@/modules/community/follow-list-page";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/u/[username]/followers">): Promise<Metadata> {
  const { username } = await params;
  const t = await getTranslations("community.follow");
  return { title: `@${username}: ${t("followers")}`, robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/u/[username]/followers">) {
  const { locale, username } = await params;
  setRequestLocale(locale as Locale);
  return <FollowListPage username={username} direction="followers" />;
}
