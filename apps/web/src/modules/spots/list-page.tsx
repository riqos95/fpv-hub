import { SPOT_ACCESS, SPOT_TERRAINS, type SpotFilters } from "@fpv/core";
import { listSpots } from "@fpv/db";
import { Plus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { SpotsExplorer } from "./explorer";
import { LegalDisclaimer, SpotCard } from "./ui";

export async function SpotsListPage({ filters }: { filters: SpotFilters }) {
  const t = await getTranslations("spots");
  const locale = await getLocale();
  const { supabase, user } = await getCurrentUser();
  const env = getSupabaseEnv();
  if (!supabase || !env) return null;

  const spots = await listSpots(supabase, filters);
  const mapSpots = spots.map((s) => ({
    id: s.id,
    name: s.name,
    lat: Number(s.public_lat),
    lng: Number(s.public_lng),
    approx: s.hide_exact,
    terrain: s.terrain,
    ratingAvg: s.rating_avg === null ? null : Number(s.rating_avg),
    ratingCount: s.rating_count,
  }));
  const filtered = !!(filters.terrain || filters.access || filters.minRating);

  return (
    <div className="animate-fade-up space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </div>
        {user ? (
          <Button asChild>
            <Link href="/spots/new" data-testid="spot-new">
              <Plus aria-hidden />
              {t("new")}
            </Link>
          </Button>
        ) : (
          <Button asChild variant="secondary">
            <Link href={{ pathname: "/auth/login", query: { next: "/spots/new" } }}>{t("loginToAdd")}</Link>
          </Button>
        )}
      </header>

      <LegalDisclaimer />

      <form action={`/${locale}/spots`} method="get" className="grid gap-3 sm:grid-cols-[repeat(3,minmax(0,1fr))_auto] sm:items-end" data-testid="spot-filters">
        <FilterSelect name="terrain" label={t("filters.terrain")} value={filters.terrain} any={t("filters.any")} options={SPOT_TERRAINS.map((v) => [v, t(`terrain.${v}`)])} />
        <FilterSelect name="access" label={t("filters.access")} value={filters.access} any={t("filters.any")} options={SPOT_ACCESS.map((v) => [v, t(`access.${v}`)])} />
        <FilterSelect name="rating" label={t("filters.rating")} value={filters.minRating ? String(filters.minRating) : undefined} any={t("filters.any")}
          options={[4, 3, 2].map((n) => [String(n), t("filters.ratingMin", { n })])} />
        <div className="flex gap-2">
          <Button type="submit">{t("filters.apply")}</Button>
          {filtered && (
            <Button asChild variant="ghost">
              <Link href="/spots">{t("filters.reset")}</Link>
            </Button>
          )}
        </div>
      </form>

      <SpotsExplorer spots={mapSpots} />
      <p className="text-xs text-muted-foreground">{t("map.privacyNote")}</p>

      <section className="space-y-4" aria-live="polite">
        <p className="text-sm text-muted-foreground" data-testid="spot-count">
          {t("count", { count: spots.length })}
        </p>
        {spots.length === 0 ? (
          <Card className="p-6 text-center text-sm text-muted-foreground">{filtered ? t("emptyFiltered") : t("empty")}</Card>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="spot-list">
            {spots.map((s, i) => (
              <li key={s.id}>
                <SpotCard spot={s} supabaseUrl={env.url} priority={i === 0} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function FilterSelect({ name, label, value, any, options }: { name: string; label: string; value: string | undefined; any: string; options: [string, string][] }) {
  const id = `f-${name}`;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} name={name} defaultValue={value ?? ""}>
        <option value="">{any}</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </Select>
    </div>
  );
}
