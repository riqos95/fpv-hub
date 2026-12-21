import type { ArticleSummary } from "@fpv/db";
import { MessageSquare } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { DemoBadge } from "@/modules/builds/ui";

export function categoryName(c: { name_pl: string; name_en: string } | null | undefined, locale: string): string {
  if (!c) return "";
  return locale === "en" ? c.name_en : c.name_pl;
}

export function LevelBadge({ level }: { level: string }) {
  const t = useTranslations("knowledge.levels");
  const variant = level === "advanced" ? "warning" : level === "intermediate" ? "default" : "muted";
  return <Badge variant={variant}>{t(level as "beginner")}</Badge>;
}

export function ArticleCard({ article }: { article: ArticleSummary }) {
  const t = useTranslations("knowledge");
  const locale = useLocale();
  return (
    <Card className="h-full transition-colors hover:border-accent/40">
      <Link prefetch={false} href={`/knowledge/${article.slug}`} className="flex h-full flex-col gap-2 p-4" data-testid="article-card">
        <span className="flex flex-wrap items-center gap-1.5">
          {article.category && <Badge variant="muted">{categoryName(article.category, locale)}</Badge>}
          <LevelBadge level={article.level} />
          {article.is_demo && <DemoBadge label={t("demo")} />}
          {!article.published_at && <Badge variant="warning">{t("draft")}</Badge>}
        </span>
        <span className="text-base font-semibold leading-snug">{article.title}</span>
        {article.excerpt && <span className="line-clamp-3 text-sm text-muted-foreground">{article.excerpt}</span>}
        <span className="mt-auto flex items-center gap-3 pt-1 text-xs text-muted-foreground">
          {article.published_at && <time dateTime={article.published_at}>{new Date(article.published_at).toLocaleDateString(locale)}</time>}
          {article.comment_count > 0 && (
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="size-3.5" aria-hidden />
              {article.comment_count}
            </span>
          )}
        </span>
      </Link>
    </Card>
  );
}
