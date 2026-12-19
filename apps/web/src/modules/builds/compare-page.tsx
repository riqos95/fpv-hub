import { BUILD_SLOTS, type SpecField, formatSpecValue, parseSpecFields, valuesDiffer } from "@fpv/core";
import { type BuildDetail, type ComponentDetail, categoryName } from "@fpv/db";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { CompareTray } from "./compare";
import { formatPln, formatRating } from "./format";
import { DemoBadge } from "./ui";

type Row = { label: string; values: (string | null)[] };

function CompareTable({ heads, rows, testId }: { heads: ReactNode[]; rows: Row[]; testId: string }) {
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm" data-testid={testId}>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="w-40 p-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground" />
            {heads.map((h, i) => (
              <th key={i} scope="col" className="p-3 text-left align-top font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const diff = valuesDiffer(r.values);
            return (
              <tr key={r.label} className={cn("border-b border-border last:border-0", diff && "bg-accent-soft/40")} data-diff={diff ? "1" : undefined}>
                <th scope="row" className="p-3 text-left text-xs font-medium text-muted-foreground">
                  {r.label}
                </th>
                {r.values.map((v, i) => (
                  <td key={i} className="p-3 align-top">
                    {v ?? "–"}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

async function Shell({ title, subtitle, back, backHref, empty, children }: { title: string; subtitle: string; back: string; backHref: string; empty: string | null; children: ReactNode }) {
  return (
    <div className="animate-fade-up space-y-6">
      <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {back}
      </Link>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        <p className="text-muted-foreground">{subtitle}</p>
      </header>
      {empty ? <Card className="p-6 text-center text-sm text-muted-foreground">{empty}</Card> : children}
    </div>
  );
}

export async function BuildsComparePage({ builds }: { builds: BuildDetail[] }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const partsOf = (b: BuildDetail, slot: string) => {
    const names = b.parts
      .filter((p) => p.slot === slot)
      .map((p) => `${p.quantity > 1 ? `${p.quantity}× ` : ""}${p.component?.name ?? p.custom_name ?? ""}`);
    return names.length ? names.join(", ") : null;
  };
  const rows: Row[] = [
    { label: t("builds.detail.category"), values: builds.map((b) => t(`domain.droneCategory.${b.category as "5inch"}`)) },
    { label: t("builds.detail.purpose"), values: builds.map((b) => t(`domain.purpose.${b.purpose as "freestyle"}`)) },
    { label: t("builds.detail.video"), values: builds.map((b) => t(`domain.video.${b.video_system as "analog"}`)) },
    { label: t("builds.detail.control"), values: builds.map((b) => t(`domain.control.${b.control_system as "elrs"}`)) },
    { label: t("builds.weight"), values: builds.map((b) => (b.weight_g ? t("builds.weightValue", { value: b.weight_g }) : null)) },
    {
      label: t("builds.cost"),
      values: builds.map((b) => {
        const v = formatPln(b.est_cost_pln, locale);
        return v ? t("builds.costValue", { value: v }) : null;
      }),
    },
    {
      label: t("builds.rating"),
      values: builds.map((b) => {
        const r = formatRating(b.rating_avg, locale);
        return r ? t("builds.ratingValue", { avg: r, count: b.rating_count }) : null;
      }),
    },
    ...BUILD_SLOTS.filter((s) => builds.some((b) => b.parts.some((p) => p.slot === s))).map((s) => ({
      label: t(`domain.slot.${s}`),
      values: builds.map((b) => partsOf(b, s)),
    })),
  ];
  return (
    <Shell
      title={t("builds.compare.title")}
      subtitle={t("builds.compare.subtitle")}
      back={t("builds.detail.back")}
      backHref="/builds"
      empty={builds.length < 2 ? t("builds.compare.empty") : null}
    >
      <CompareTable
        testId="compare-table"
        heads={builds.map((b) => (
          <span key={b.id} className="space-y-1">
            <Link href={`/builds/${b.id}`} className="hover:text-accent">
              {b.name}
            </Link>
            {b.is_demo && (
              <span className="block">
                <DemoBadge label={t("builds.demo")} />
              </span>
            )}
          </span>
        ))}
        rows={rows}
      />
      <p className="text-xs text-muted-foreground">{t("builds.costHint")}</p>
      <CompareTray kind="builds" />
    </Shell>
  );
}

export async function ComponentsComparePage({ components }: { components: ComponentDetail[] }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const labels = { yes: t("catalog.yes"), no: t("catalog.no") };
  // Suma pól specyfikacji z kategorii porównywanych części (kolejność z pierwszej kategorii).
  const fields = new Map<string, SpecField>();
  for (const c of components) for (const f of parseSpecFields(c.category?.spec_fields)) if (!fields.has(f.key)) fields.set(f.key, f);
  const lang = locale === "en" ? "en" : "pl";
  const rows: Row[] = [
    { label: t("catalog.category"), values: components.map((c) => categoryName(c.category, locale) || null) },
    { label: t("catalog.manufacturer"), values: components.map((c) => c.manufacturer) },
    {
      label: t("catalog.price"),
      values: components.map((c) => {
        const v = formatPln(c.price_pln, locale);
        if (v) return t("catalog.priceValue", { value: v });
        const b = c.build_price ? formatPln(c.build_price.median, locale) : null;
        return b ? t("catalog.priceFromBuilds", { value: b }) : null;
      }),
    },
    {
      label: t("builds.rating"),
      values: components.map((c) => {
        const r = formatRating(c.rating_avg, locale);
        return r ? t("catalog.rating", { avg: r, count: c.review_count }) : null;
      }),
    },
    ...[...fields.values()].map((f) => ({
      label: f.label[lang],
      values: components.map((c) => formatSpecValue(f, (c.specs as Record<string, unknown> | null)?.[f.key], locale, labels)),
    })),
  ];
  return (
    <Shell
      title={t("catalog.compare.title")}
      subtitle={t("catalog.compare.subtitle")}
      back={t("catalog.back")}
      backHref="/components"
      empty={components.length < 2 ? t("catalog.compare.empty") : null}
    >
      <CompareTable
        testId="compare-table"
        heads={components.map((c) => (
          <span key={c.id} className="space-y-1">
            <Link href={`/components/${c.id}`} className="hover:text-accent">
              {c.name}
            </Link>
            {c.is_demo && (
              <span className="block">
                <DemoBadge label={t("catalog.demo")} />
              </span>
            )}
          </span>
        ))}
        rows={rows}
      />
      <p className="text-xs text-muted-foreground">{t("catalog.disclaimer")}</p>
      <CompareTray kind="components" />
    </Shell>
  );
}
