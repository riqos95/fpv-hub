import { type ComponentSummary, categoryName } from "@fpv/db";
import { BadgeCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { CompareToggle } from "@/modules/builds/compare";
import { formatPln, formatRating } from "@/modules/builds/format";
import { DemoBadge, Stars } from "@/modules/builds/ui";
import { CategoryIcon } from "./icons";

export function ComponentCard({ component: c }: { component: ComponentSummary }) {
  const t = useTranslations("catalog");
  const locale = useLocale();
  const price = formatPln(c.price_pln, locale);
  const rating = formatRating(c.rating_avg, locale);
  return (
    <Card className="flex h-full flex-col gap-3 p-4" data-testid="component-card">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted-foreground">
          <CategoryIcon name={c.category?.icon} className="size-5" />
        </span>
        <div className="min-w-0 space-y-1">
          <h3 className="font-semibold leading-snug">
            <Link href={`/components/${c.id}`} className="hover:text-accent">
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
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{price ? t("priceValue", { value: price }) : t("noPrice")}</span>
        <span className="inline-flex items-center gap-1.5">
          <Stars value={rating ? Number(c.rating_avg) : null} />
          {rating ? t("rating", { avg: rating, count: c.review_count }) : t("noRating")}
        </span>
      </div>
      <CompareToggle kind="components" id={c.id} className="self-start" />
    </Card>
  );
}
