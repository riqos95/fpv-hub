import { type BuildSummary, BUILD_MEDIA_BUCKET, publicStorageUrl } from "@fpv/db";
import { MessageSquare, Scale, Wallet, Wrench } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { CompareToggle } from "./compare";
import { formatPln, formatRating } from "./format";
import { DemoBadge, Stars } from "./ui";

/** `priority`: pierwsza karta na ekranie ładuje zdjęcie od razu (szybszy LCP), pozostałe leniwie. */
export function BuildCard({
  build,
  supabaseUrl,
  showCompare = true,
  priority = false,
}: {
  build: BuildSummary;
  supabaseUrl: string;
  showCompare?: boolean;
  priority?: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const cover = build.media[0];
  const cost = formatPln(build.est_cost_pln, locale);
  const rating = formatRating(build.rating_avg, locale);
  const author = build.is_demo && !build.author ? t("builds.demoAuthor") : (build.author?.display_name ?? build.author?.username ?? "");

  return (
    <Card className="flex h-full flex-col overflow-hidden" data-testid="build-card">
      <Link prefetch={false} href={`/builds/${build.id}`} className="group block" tabIndex={-1} aria-hidden>
        <div className="relative aspect-[16/10] bg-surface-2">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- pliki z Supabase Storage, zmniejszone na urządzeniu autora
            <img
              src={publicStorageUrl(supabaseUrl, BUILD_MEDIA_BUCKET, cover.thumb_path ?? cover.path)}
              alt=""
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : undefined}
              decoding="async"
              className="size-full object-cover transition-transform group-hover:scale-[1.02]"
            />
          ) : (
            <span className="grid size-full place-items-center text-muted-foreground/60">
              <Wrench className="size-10" aria-hidden />
            </span>
          )}
        </div>
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            <Badge>{t(`domain.droneCategory.${build.category as "5inch"}`)}</Badge>
            {/* „other” = inne albo nie podano (szybkie dodanie): sama etykieta „Inny” nic nie mówi. */}
            {build.video_system !== "other" && <Badge variant="muted">{t(`domain.video.${build.video_system as "analog"}`)}</Badge>}
            {build.purpose !== "other" && <Badge variant="muted">{t(`domain.purpose.${build.purpose as "freestyle"}`)}</Badge>}
            {build.is_demo && <DemoBadge label={t("builds.demo")} />}
            {!build.published_at && <Badge variant="warning">{t("builds.draft")}</Badge>}
          </div>
          <h2 className="font-semibold leading-snug">
            <Link prefetch={false} href={`/builds/${build.id}`} className="hover:text-accent">
              {build.name}
            </Link>
          </h2>
          <p className="text-xs text-muted-foreground">{author}</p>
        </div>
        <dl className="mt-auto grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Wallet className="size-3.5" aria-hidden />
            <dt className="sr-only">{t("builds.cost")}</dt>
            <dd>{cost ? t("builds.costValue", { value: cost }) : t("builds.costNone")}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <Scale className="size-3.5" aria-hidden />
            <dt className="sr-only">{t("builds.weight")}</dt>
            <dd>{build.weight_g ? t("builds.weightValue", { value: build.weight_g }) : "–"}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt className="sr-only">{t("builds.rating")}</dt>
            <Stars value={rating ? Number(build.rating_avg) : null} />
            <dd>{rating ? t("builds.ratingValue", { avg: rating, count: build.rating_count }) : t("builds.noRating")}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <MessageSquare className="size-3.5" aria-hidden />
            <dt className="sr-only">{t("community.comment.title")}</dt>
            <dd>{build.comment_count}</dd>
          </div>
        </dl>
        {showCompare && build.published_at ? <CompareToggle kind="builds" id={build.id} className="self-start" /> : null}
      </div>
    </Card>
  );
}
