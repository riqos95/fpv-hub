import { REGULATIONS_CATEGORY, parseMarkdown } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { canonical } from "@/lib/seo";
import { BackupNotice } from "@/modules/backup/notice";
import { snapshotArticles } from "@/modules/backup/snapshot";
import { DemoBadge } from "@/modules/builds/ui";
import { LevelBadge } from "@/modules/knowledge/article-card";
import { RegulationsWarning } from "@/modules/knowledge/article-page";
import { MarkdownView } from "@/modules/knowledge/markdown-view";

export const dynamic = "force-dynamic";

const find = (slug: string) => snapshotArticles.find((a) => a.slug === slug);

export async function generateMetadata({ params }: PageProps<"/[locale]/backup/knowledge/[slug]">): Promise<Metadata> {
  const a = find((await params).slug);
  return a ? { title: a.title, description: a.excerpt, ...(await canonical(`/knowledge/${a.slug}`)) } : {};
}

export default async function Page({ params }: PageProps<"/[locale]/backup/knowledge/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("knowledge");
  const a = find(slug);
  if (!a) notFound();
  return (
    <div className="animate-fade-up mx-auto max-w-3xl space-y-6">
      <BackupNotice />
      <Link href="/knowledge" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <LevelBadge level={a.level} />
          {a.is_demo && <DemoBadge label={t("demo")} />}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{a.title}</h1>
      </div>
      {a.category?.slug === REGULATIONS_CATEGORY && <RegulationsWarning />}
      {a.is_demo && <Alert>{t("demoNote")}</Alert>}
      <Card className="p-5 md:p-7">
        <MarkdownView blocks={parseMarkdown(a.body, { isAllowedImage: () => false })} />
      </Card>
    </div>
  );
}
