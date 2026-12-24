import { type ComponentSummary, categoryName } from "@fpv/db";
import { BadgeCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { CompareToggle } from "@/modules/builds/compare";
import { formatPln, formatRating } from "@/modules/builds/format";
import { DemoBadge, Stars } from "@/modules/builds/ui";
import { PartThumb } from "./part-thumb";

export function ComponentCard({ component: c, showCompare = true }: { component: ComponentSummary; showCompare?: boolean }) {
  const t = useTranslations("catalog");
  const locale = useLocale();
  const price = formatPln(c.price_pln, locale);
  const buildPrice = c.build_price ? formatPln(c.build_price.median, locale) : null;
  const rating = formatRating(c.rating_avg, locale);
  return (
    <Card className="flex h-full flex-col gap-3 p-4" data-testid="component-card">
      <Link prefetch={false} href={`/components/${c.id}`} tabIndex={-1} aria-hidden className="block">
        <PartThumb part={c} />
      </Link>
      <div className="flex items-start gap-3">
        <div className="min-w-0 space-y-1">
          <h3 className="font-semibold leading-snug">
            <Link prefetch={false} href={`/components/${c.id}`} className="hover:text-accent">
              {c.name}
            </Link>
          </h3>
          <p className="text-xs text-muted-foreground">
            {c.manufacturer} · {categoryName(c.category, locale)}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {c.is_demo && <DemoBadge label={t("demo")} />}
        {c.verified && (
          <Badge>
            <BadgeCheck className="mr-1 size-3.5" aria-hidden />
            {t("verified")}
          </Badge>
        )}
        {c.from_build && !c.verified && (
          <Badge variant="muted" data-testid="from-build-badge">
            {t("fromBuild")}
          </Badge>
        )}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground" data-testid="component-card-price">
          {price ? t("priceValue", { value: price }) : buildPrice ? t("priceFromBuilds", { value: buildPrice }) : t("noPrice")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Stars value={rating ? Number(c.rating_avg) : null} />
          {rating ? t("rating", { avg: rating, count: c.review_count }) : t("noRating")}
        </span>
      </div>
      {showCompare && <CompareToggle kind="components" id={c.id} className="self-start" />}
    </Card>
  );
}
