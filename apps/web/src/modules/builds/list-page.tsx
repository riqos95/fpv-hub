import { BUILD_LIMITS, BUILD_PURPOSES, BUILD_SORTS, type BuildFilters, DRONE_CATEGORIES, VIDEO_SYSTEMS } from "@fpv/core";
import { listBuilds } from "@fpv/db";
import { Plus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { BuildCard } from "./build-card";
import { CompareTray } from "./compare";
import { Pagination } from "./ui";

export async function BuildsListPage({ filters }: { filters: BuildFilters }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const { supabase, user } = await getCurrentUser();
  const env = getSupabaseEnv();
  if (!supabase || !env) return null;

  const { builds, total } = await listBuilds(supabase, { ...filters, limit: BUILD_LIMITS.pageSize });
  const pages = Math.max(1, Math.ceil(total / BUILD_LIMITS.pageSize));
  const query = (page: number) => {
    const q: Record<string, string> = {};
    if (filters.category) q.category = filters.category;
    if (filters.videoSystem) q.video = filters.videoSystem;
    if (filters.purpose) q.purpose = filters.purpose;
    if (filters.priceMin !== undefined) q.min = String(filters.priceMin);
    if (filters.priceMax !== undefined) q.max = String(filters.priceMax);
    if (filters.sort !== "new") q.sort = filters.sort;
    if (page > 1) q.page = String(page);
    return { pathname: "/builds", query: q };
  };

  return (
    <div className="animate-fade-up space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("builds.title")}</h1>
          <p className="text-muted-foreground">{t("builds.subtitle")}</p>
        </div>
        {user ? (
          <Button asChild>
            <Link href="/builds/new">
              <Plus aria-hidden />
              {t("builds.new")}
            </Link>
          </Button>
        ) : (
          <Button asChild variant="secondary">
            <Link href={{ pathname: "/auth/login", query: { next: "/builds/new" } }}>{t("builds.loginToCreate")}</Link>
          </Button>
        )}
      </header>

      <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardContent className="pt-5">
              <form action={`/${locale}/builds`} method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1" data-testid="build-filters">
                <FilterSelect name="category" label={t("builds.filters.category")} value={filters.category} any={t("builds.filters.any")}
                  options={DRONE_CATEGORIES.map((c) => [c, t(`domain.droneCategory.${c}`)])} />
                <FilterSelect name="video" label={t("builds.filters.video")} value={filters.videoSystem} any={t("builds.filters.any")}
                  options={VIDEO_SYSTEMS.map((v) => [v, t(`domain.video.${v}`)])} />
                <FilterSelect name="purpose" label={t("builds.filters.purpose")} value={filters.purpose} any={t("builds.filters.any")}
                  options={BUILD_PURPOSES.map((p) => [p, t(`domain.purpose.${p}`)])} />
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="f-min">{t("builds.filters.priceMin")}</Label>
                    <Input id="f-min" name="min" type="number" inputMode="numeric" min={0} step={1} defaultValue={filters.priceMin ?? ""} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="f-max">{t("builds.filters.priceMax")}</Label>
                    <Input id="f-max" name="max" type="number" inputMode="numeric" min={0} step={1} defaultValue={filters.priceMax ?? ""} />
                  </div>
                </div>
                <FilterSelect name="sort" label={t("builds.filters.sort")} value={filters.sort}
                  options={BUILD_SORTS.map((s) => [s, t(`builds.sort.${s}`)])} />
                <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
                  <Button type="submit" className="flex-1">{t("builds.filters.apply")}</Button>
                  <Button asChild variant="ghost">
                    <Link href="/builds">{t("builds.filters.reset")}</Link>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </aside>

        <section className="min-w-0 space-y-4" aria-live="polite">
          <p className="text-sm text-muted-foreground" data-testid="build-count">{t("builds.count", { count: total })}</p>
          {builds.length === 0 ? (
            <Card className="p-6 text-center text-sm text-muted-foreground">{t("builds.empty")}</Card>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="build-list">
              {builds.map((b, i) => (
                <li key={b.id}>
                  <BuildCard build={b} supabaseUrl={env.url} priority={i < 2} />
                </li>
              ))}
            </ul>
          )}
          <Pagination page={filters.page} pages={pages} hrefFor={query} />
        </section>
      </div>
      <CompareTray kind="builds" />
    </div>
  );
}

function FilterSelect({
  name,
  label,
  value,
  any,
  options,
}: {
  name: string;
  label: string;
  value: string | undefined;
  any?: string;
  options: [string, string][];
}) {
  const id = `f-${name}`;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} name={name} defaultValue={value ?? ""}>
        {any !== undefined && <option value="">{any}</option>}
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </Select>
    </div>
  );
}
