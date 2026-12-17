import { ARTICLE_LEVELS, ARTICLE_LIMITS, type KnowledgeFilters } from "@fpv/core";
import { countArticlesByCategory, listArticleCategories, listArticles } from "@fpv/db";
import { ArrowRight, ClipboardCheck, Plus, Search } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { Pagination, Pill } from "@/modules/builds/ui";
import { ArticleCard, categoryName } from "./article-card";
import { getEditorContext } from "./server";

export async function KnowledgeListPage({ filters }: { filters: KnowledgeFilters }) {
  const t = await getTranslations("knowledge");
  const locale = await getLocale();
  const ctx = await getEditorContext();
  const { supabase } = ctx;
  if (!supabase) return null;

  const [categories, counts, { articles, total }, drafts] = await Promise.all([
    listArticleCategories(supabase),
    countArticlesByCategory(supabase),
    listArticles(supabase, {
      categorySlug: filters.category,
      level: filters.level,
      query: filters.q,
      page: filters.page,
      limit: ARTICLE_LIMITS.pageSize,
    }),
    ctx.role ? listArticles(supabase, { drafts: true, limit: 50 }).then((r) => r.articles) : Promise.resolve([]),
  ]);
  const pages = Math.max(1, Math.ceil(total / ARTICLE_LIMITS.pageSize));
  const href = (o: { category?: string; page?: number }) => {
    const q: Record<string, string> = {};
    const category = "category" in o ? o.category : filters.category;
    if (category) q.category = category;
    if (filters.level) q.level = filters.level;
    if (filters.q) q.q = filters.q;
    if (o.page && o.page > 1) q.page = String(o.page);
    return { pathname: "/knowledge", query: q };
  };
  const totalAll = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="animate-fade-up space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </div>
        {ctx.role && (
          <Button asChild>
            <Link href="/knowledge/new" data-testid="article-new">
              <Plus aria-hidden />
              {t("new")}
            </Link>
          </Button>
        )}
      </header>

      <Link
        href="/cheatsheet"
        className="flex items-center gap-3 rounded-xl border border-accent/40 bg-accent-soft p-4 transition-colors hover:border-accent"
        data-testid="cheatsheet-link"
      >
        <ClipboardCheck className="size-6 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t("cheatsheetLink")}</span>
          <span className="block text-sm text-muted-foreground">{t("cheatsheetDescription")}</span>
        </span>
        <ArrowRight className="size-5 shrink-0 text-accent" aria-hidden />
      </Link>

      <form action={`/${locale}/knowledge`} method="get" className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end" role="search" data-testid="knowledge-search">
        {filters.category && <input type="hidden" name="category" value={filters.category} />}
        <div className="space-y-1.5">
          <Label htmlFor="kb-q">{t("search")}</Label>
          <Input id="kb-q" name="q" type="search" defaultValue={filters.q ?? ""} maxLength={ARTICLE_LIMITS.searchMax} placeholder={t("searchPlaceholder")} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="kb-level">{t("level")}</Label>
          <Select id="kb-level" name="level" defaultValue={filters.level ?? ""}>
            <option value="">{t("anyLevel")}</option>
            {ARTICLE_LEVELS.map((l) => (
              <option key={l} value={l}>
                {t(`levels.${l}`)}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit">
          <Search aria-hidden />
          {t("searchButton")}
        </Button>
      </form>

      <nav className="flex flex-wrap gap-2" aria-label={t("categories")} data-testid="knowledge-categories">
        <Pill href={href({ category: undefined })} active={!filters.category}>
          {`${t("allCategories")} (${totalAll})`}
        </Pill>
        {categories.map((c) => (
          <Pill key={c.id} href={href({ category: c.slug })} active={filters.category === c.slug}>
            {`${categoryName(c, locale)} (${counts[c.id] ?? 0})`}
          </Pill>
        ))}
      </nav>

      {ctx.role && drafts.length > 0 && (
        <section className="space-y-3" data-testid="article-drafts">
          <h2 className="text-lg font-semibold">{t("drafts")}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {drafts.map((a) => (
              <li key={a.id}>
                <ArticleCard article={a} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-4" aria-live="polite">
        <p className="text-sm text-muted-foreground" data-testid="article-count">
          {t("count", { count: total })}
        </p>
        {articles.length === 0 ? (
          <Card className="p-6 text-center text-sm text-muted-foreground">{t("empty")}</Card>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="article-list">
            {articles.map((a) => (
              <li key={a.id}>
                <ArticleCard article={a} />
              </li>
            ))}
          </ul>
        )}
        <Pagination page={filters.page} pages={pages} hrefFor={(p) => href({ page: p })} />
      </section>
    </div>
  );
}
