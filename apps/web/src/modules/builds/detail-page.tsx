import { BUILD_SLOTS, estimateBuildCost } from "@fpv/core";
import {
  BUILD_MEDIA_BUCKET,
  type BuildDetail,
  avatarUrl,
  countCommentReactions,
  getViewerBuildState,
  getViewerCommentReactions,
  listComments,
  publicStorageUrl,
  threadComments,
} from "@fpv/db";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { getCurrentUser } from "@/lib/supabase/server";
import { CommentsSection } from "@/modules/community/comments";
import { TimeAgo, UserText } from "@/modules/community/post-parts";
import { ShareButton } from "@/modules/shared/share-button";
import { BuildActions } from "./build-actions";
import { CompareTray } from "./compare";
import { formatPln, formatRating, toNumber } from "./format";
import { RatingWidget } from "./rating-widget";
import { DemoBadge, SpecRow, Stars } from "./ui";
import { RankBadge } from "@/modules/ranks/rank-badge";

type Ctx = Awaited<ReturnType<typeof getCurrentUser>>;

export async function BuildDetailPage({ build, ctx, supabaseUrl }: { build: BuildDetail; ctx: Ctx; supabaseUrl: string }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const { supabase, user } = ctx;
  if (!supabase) return null;

  const isAuthor = !!user && build.author_id === user.id;
  const [state, comments] = await Promise.all([
    user ? getViewerBuildState(supabase, user.id, build.id) : Promise.resolve({ rating: null, bookmarked: false }),
    listComments(supabase, { buildId: build.id }),
  ]);
  const commentIds = comments.map((c) => c.id);
  const [myCommentReactions, reactionCounts] = await Promise.all([
    user ? getViewerCommentReactions(supabase, user.id, commentIds) : Promise.resolve({}),
    countCommentReactions(supabase, commentIds),
  ]);
  const now = new Date().toISOString();

  const parts = [...build.parts].sort((a, b) => BUILD_SLOTS.indexOf(a.slot as never) - BUILD_SLOTS.indexOf(b.slot as never) || a.position - b.position);
  const estimate = estimateBuildCost(
    parts.map((p) => ({ quantity: p.quantity, pricePln: toNumber(p.price_pln), catalogPricePln: toNumber(p.component?.price_pln) })),
  );
  const cost = formatPln(build.est_cost_pln ?? estimate.total, locale);
  const rating = formatRating(build.rating_avg, locale);
  const authorName = build.is_demo && !build.author ? t("builds.demoAuthor") : (build.author?.display_name ?? build.author?.username ?? "");
  const published = !!build.published_at && !build.hidden_at;

  return (
    <div className="animate-fade-up space-y-6">
      <Link href="/builds" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("builds.detail.back")}
      </Link>

      <header className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <Badge>{t(`domain.droneCategory.${build.category as "5inch"}`)}</Badge>
          {build.purpose !== "other" && <Badge variant="muted">{t(`domain.purpose.${build.purpose as "freestyle"}`)}</Badge>}
          {build.is_demo && <DemoBadge label={t("builds.demo")} />}
          {!build.published_at && <Badge variant="warning">{t("builds.draft")}</Badge>}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{build.name}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          {build.author ? (
            <Link href={`/u/${build.author.username}`} className="inline-flex items-center gap-2 hover:text-foreground">
              <Avatar src={avatarUrl(supabaseUrl, build.author.avatar_path)} name={authorName} className="size-6" />
              {authorName}
              <RankBadge points={build.author.points} />
            </Link>
          ) : (
            <span>{authorName}</span>
          )}
          {build.published_at && (
            <span>
              {t("builds.detail.published")} <TimeAgo date={build.published_at} now={now} />
              {build.edited_at ? ` · ${t("builds.detail.edited")}` : ""}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Stars value={rating ? Number(build.rating_avg) : null} />
            {rating ? t("builds.ratingValue", { avg: rating, count: build.rating_count }) : t("builds.noRating")}
          </span>
          {build.copy_count > 0 && <span>{t("builds.copies", { count: build.copy_count })}</span>}
        </div>
        <BuildActions
          buildId={build.id}
          isAuthor={isAuthor}
          loggedIn={!!user}
          published={published}
          bookmarked={state.bookmarked}
          canReport={!!user && !isAuthor && !build.is_demo}
        />
        {published && <ShareButton title={build.name} />}
      </header>

      {build.hidden_at && (
        <Alert variant="warning">
          {t("builds.hidden")}
          {build.hidden_reason ? ` ${t("builds.hiddenReason", { reason: build.hidden_reason })}` : ""}
        </Alert>
      )}
      {isAuthor && parts.length === 0 && (
        <Alert variant="info">
          {t("builds.quick.addPartsHint")}{" "}
          <Link href={`/builds/${build.id}/edit`} className="font-medium underline">
            {t("builds.quick.addPartsLink")}
          </Link>
        </Alert>
      )}
      {build.is_demo && (
        <Alert variant="info">
          {t("builds.demoNote")}
        </Alert>
      )}
      {build.copied_from && (
        <p className="text-sm text-muted-foreground">
          {t("builds.detail.copiedFrom")} ·{" "}
          <Link href={`/builds/${build.copied_from}`} className="text-accent hover:underline">
            {t("builds.detail.openOriginal")}
          </Link>
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          {build.media.length > 0 && (
            <section aria-label={t("builds.detail.gallery")} className="grid gap-2 sm:grid-cols-2" data-testid="build-gallery">
              {build.media.map((m, i) => (
                // eslint-disable-next-line @next/next/no-img-element -- pliki z Supabase Storage
                <img
                  key={m.id}
                  src={publicStorageUrl(supabaseUrl, BUILD_MEDIA_BUCKET, m.path)}
                  alt=""
                  width={m.width ?? undefined}
                  height={m.height ?? undefined}
                  loading={i === 0 ? "eager" : "lazy"}
                  decoding="async"
                  className={`w-full rounded-lg border border-border object-cover ${i === 0 && build.media.length % 2 === 1 ? "sm:col-span-2" : ""}`}
                />
              ))}
            </section>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{t("builds.detail.parts")}</CardTitle>
            </CardHeader>
            <CardContent>
              {parts.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("builds.detail.noParts")}</p>
              ) : (
                <ul className="divide-y divide-border" data-testid="build-parts">
                  {parts.map((p) => {
                    const unit = toNumber(p.price_pln) ?? toNumber(p.component?.price_pln);
                    return (
                      <li key={p.id} className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-start sm:gap-4">
                        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          {t(`domain.slot.${p.slot as "frame"}`)}
                        </span>
                        <span className="min-w-0 space-y-0.5">
                          {p.component ? (
                            <Link href={`/components/${p.component.id}`} className="font-medium hover:text-accent">
                              {p.component.name}
                            </Link>
                          ) : (
                            <span className="font-medium">{p.custom_name}</span>
                          )}
                          <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            {p.component ? (
                              <>
                                <span>{p.component.manufacturer}</span>
                                {p.component.is_demo && <DemoBadge label={t("catalog.demo")} />}
                              </>
                            ) : (
                              <span>{t("builds.detail.customPart")}</span>
                            )}
                            {p.notes && <span>· {p.notes}</span>}
                          </span>
                        </span>
                        <span className="text-sm tabular-nums sm:text-right">
                          {p.quantity > 1 ? `${p.quantity} × ` : ""}
                          {unit !== null ? formatPln(unit, locale) : "–"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("builds.detail.description")}</CardTitle>
            </CardHeader>
            <CardContent>
              {build.description ? <UserText text={build.description} className="text-sm" /> : <p className="text-sm text-muted-foreground">{t("builds.detail.noDescription")}</p>}
            </CardContent>
          </Card>

          <Card className="p-4 md:p-5">
            <CommentsSection
              target={{ buildId: build.id }}
              path={`/builds/${build.id}`}
              threads={threadComments(comments)}
              viewerId={user?.id ?? null}
              reactions={myCommentReactions}
              reactionCounts={reactionCounts}
              supabaseUrl={supabaseUrl}
              now={now}
              canComment={published}
            />
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <Card>
            <CardHeader>
              <CardTitle>{t("builds.detail.specs")}</CardTitle>
            </CardHeader>
            <dl className="divide-y divide-border border-t border-border" data-testid="build-specs">
              <SpecRow label={t("builds.detail.category")}>{t(`domain.droneCategory.${build.category as "5inch"}`)}</SpecRow>
              <SpecRow label={t("builds.detail.purpose")}>{build.purpose === "other" ? t("builds.detail.otherOrUnset") : t(`domain.purpose.${build.purpose as "freestyle"}`)}</SpecRow>
              <SpecRow label={t("builds.detail.video")}>{build.video_system === "other" ? t("builds.detail.otherOrUnset") : t(`domain.video.${build.video_system as "analog"}`)}</SpecRow>
              <SpecRow label={t("builds.detail.control")}>{build.control_system === "other" ? t("builds.detail.otherOrUnset") : t(`domain.control.${build.control_system as "elrs"}`)}</SpecRow>
              <SpecRow label={t("builds.weight")}>{build.weight_g ? t("builds.weightValue", { value: build.weight_g }) : "–"}</SpecRow>
              <SpecRow label={t("builds.cost")}>
                <span data-testid="build-cost">{cost ? t("builds.costValue", { value: cost }) : t("builds.costNone")}</span>
                {estimate.unpriced > 0 && (
                  <span className="block text-xs text-muted-foreground">{t("builds.costPartial", { count: estimate.unpriced })}</span>
                )}
              </SpecRow>
            </dl>
            <p className="px-4 py-3 text-xs text-muted-foreground">{t("builds.costHint")}</p>
          </Card>
          {user && !isAuthor && published && (
            <Card className="p-4">
              <RatingWidget buildId={build.id} initial={state.rating} />
            </Card>
          )}
          {isAuthor && (
            <Card className="space-y-1.5 p-4 text-sm" data-testid="rating-own-note">
              <p className="font-medium">{t("builds.rate.title")}</p>
              <p className="text-muted-foreground">{published ? t("builds.rate.own") : t("builds.rate.ownDraft")}</p>
            </Card>
          )}
          {!user && published && (
            <Card className="p-4 text-sm">
              <Link href={{ pathname: "/auth/login", query: { next: `/builds/${build.id}` } }} className="text-accent hover:underline">
                {t("builds.rate.login")}
              </Link>
            </Card>
          )}
        </aside>
      </div>
      <CompareTray kind="builds" />
    </div>
  );
}
