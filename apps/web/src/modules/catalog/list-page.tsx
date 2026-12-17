import { COMPONENT_LIMITS, COMPONENT_SORTS, type ComponentFilters, normalizeUserSearch } from "@fpv/core";
import { categoryName, listCategories, listComponents } from "@fpv/db";
import { Plus, Search } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { CompareTray } from "@/modules/builds/compare";
import { Pagination, Pill } from "@/modules/builds/ui";
import { ComponentCard } from "./component-card";
import { CategoryIcon } from "./icons";

export async function ComponentsListPage({ filters }: { filters: ComponentFilters }) {
  const t = await getTranslations("catalog");
  const locale = await getLocale();
  const { supabase } = await getCurrentUser();
  if (!supabase) return null;

  const query = normalizeUserSearch(filters.q) ?? undefined;
  const [categories, { components, total }] = await Promise.all([
    listCategories(supabase),
    listComponents(supabase, {
      query,
      categorySlug: filters.category,
      priceMin: filters.priceMin,
      priceMax: filters.priceMax,
      verifiedOnly: filters.verifiedOnly,
      sort: filters.sort,
      page: filters.page,
      limit: COMPONENT_LIMITS.pageSize,
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / COMPONENT_LIMITS.pageSize));

  const href = (patch: Partial<ComponentFilters>) => {
    const f = { ...filters, page: 1, ...patch };
    const q: Record<string, string> = {};
    if (f.q) q.q = f.q;
    if (f.category) q.category = f.category;
    if (f.priceMin !== undefined) q.min = String(f.priceMin);
    if (f.priceMax !== undefined) q.max = String(f.priceMax);
    if (f.verifiedOnly) q.verified = "1";
    if (f.sort !== "new") q.sort = f.sort;
    if (f.page > 1) q.page = String(f.page);
    return { pathname: "/components", query: q };
  };

  return (
    <div className="animate-fade-up space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Button asChild variant="secondary">
          <Link href="/components/submit" data-testid="submit-component-link">
            <Plus aria-hidden />
            {t("submitLink")}
          </Link>
        </Button>
      </header>
      <Alert variant="info" data-testid="catalog-disclaimer">
        <span>
          {t("disclaimer")} {t("addedBy")}
        </span>
      </Alert>

      <nav aria-label={t("category")} className="flex flex-wrap gap-2" data-testid="category-pills">
        <Pill href={href({ category: undefined })} active={!filters.category}>
          {t("allCategories")}
        </Pill>
        {categories.map((c) => (
          <Pill key={c.id} href={href({ category: c.slug })} active={filters.category === c.slug}>
            <span className="inline-flex items-center gap-1.5">
              <CategoryIcon name={c.icon} className="size-3.5" />
              {categoryName(c, locale)}
            </span>
          </Pill>
        ))}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardContent className="pt-5">
              <form action={`/${locale}/components`} method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1" data-testid="component-filters">
                {filters.category && <input type="hidden" name="category" value={filters.category} />}
                <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                  <Label htmlFor="c-q">{t("search")}</Label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input id="c-q" name="q" type="search" defaultValue={filters.q ?? ""} maxLength={COMPONENT_LIMITS.searchMax} className="pl-9" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="c-min">{t("filters.priceMin")}</Label>
                    <Input id="c-min" name="min" type="number" inputMode="numeric" min={0} step={1} defaultValue={filters.priceMin ?? ""} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="c-max">{t("filters.priceMax")}</Label>
                    <Input id="c-max" name="max" type="number" inputMode="numeric" min={0} step={1} defaultValue={filters.priceMax ?? ""} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-sort">{t("filters.sort")}</Label>
                  <Select id="c-sort" name="sort" defaultValue={filters.sort}>
                    {COMPONENT_SORTS.map((s) => (
                      <option key={s} value={s}>
                        {t(`sort.${s}`)}
                      </option>
                    ))}
                  </Select>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="verified" value="1" defaultChecked={filters.verifiedOnly} className="size-4 accent-[var(--color-accent)]" />
                  {t("filters.verifiedOnly")}
                </label>
                <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
                  <Button type="submit" className="flex-1">
                    {t("filters.apply")}
                  </Button>
                  <Button asChild variant="ghost">
                    <Link href="/components">{t("filters.reset")}</Link>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </aside>

        <section className="min-w-0 space-y-4" aria-live="polite">
          <p className="text-sm text-muted-foreground" data-testid="component-count">
            {t("count", { count: total })}
          </p>
          {components.length === 0 ? (
            <Card className="p-6 text-center text-sm text-muted-foreground">{t("empty")}</Card>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="component-list">
              {components.map((c) => (
                <li key={c.id}>
                  <ComponentCard component={c} />
                </li>
              ))}
            </ul>
          )}
          <Pagination page={filters.page} pages={pages} hrefFor={(p) => href({ page: p })} />
        </section>
      </div>
      <CompareTray kind="components" />
    </div>
  );
}
