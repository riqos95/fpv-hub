import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { withSeo } from "@/lib/seo";
import { BackupNotice } from "@/modules/backup/notice";
import { snapshotArticles } from "@/modules/backup/snapshot";
import { ArticleCard } from "@/modules/knowledge/article-card";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("knowledge");
  return withSeo("knowledge", { title: t("title"), description: t("subtitle") });
}

export default async function Page({ params }: PageProps<"/[locale]/backup/knowledge">) {
  setRequestLocale((await params).locale as Locale);
  const t = await getTranslations("knowledge");
  return (
    <div className="animate-fade-up space-y-6">
      <BackupNotice />
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {snapshotArticles.map((a) => (
          <li key={a.id}>
            <ArticleCard article={a} />
          </li>
        ))}
      </ul>
    </div>
  );
}
