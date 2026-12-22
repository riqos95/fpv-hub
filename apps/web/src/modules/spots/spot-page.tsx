import {
  SPOT_MEDIA_BUCKET,
  type SpotDetail,
  avatarUrl,
  countCommentReactions,
  getSpotExactLocation,
  getViewerCommentReactions,
  getViewerSpotState,
  listComments,
  publicStorageUrl,
  threadComments,
} from "@fpv/db";
import { ArrowLeft, EyeOff, LocateFixed } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { getCurrentUser } from "@/lib/supabase/server";
import { RatingWidget } from "@/modules/builds/rating-widget";
import { SpecRow, Stars } from "@/modules/builds/ui";
import { CommentsSection } from "@/modules/community/comments";
import { TimeAgo, UserText } from "@/modules/community/post-parts";
import { SpotMapLazy } from "./explorer";
import { SpotActions } from "./spot-actions";
import { AccessBadge, LegalDisclaimer } from "./ui";
import { RankBadge } from "@/modules/ranks/rank-badge";

type Ctx = Awaited<ReturnType<typeof getCurrentUser>>;

export async function SpotDetailPage({ spot, ctx, supabaseUrl }: { spot: SpotDetail; ctx: Ctx; supabaseUrl: string }) {
  const t = await getTranslations("spots");
  const tRate = await getTranslations("builds.rate");
  const locale = await getLocale();
  const { supabase, user } = ctx;
  if (!supabase) return null;

  const isAuthor = !!user && spot.author_id === user.id;
  const [state, comments, exact] = await Promise.all([
    user ? getViewerSpotState(supabase, user.id, spot.id) : Promise.resolve({ rating: null, bookmarked: false }),
    listComments(supabase, { spotId: spot.id }),
    // Dokładna pozycja: baza zwraca ją wyłącznie autorowi.
    isAuthor ? getSpotExactLocation(supabase, spot.id) : Promise.resolve(null),
  ]);
  const commentIds = comments.map((c) => c.id);
  const [myCommentReactions, reactionCounts] = await Promise.all([
    user ? getViewerCommentReactions(supabase, user.id, commentIds) : Promise.resolve({}),
    countCommentReactions(supabase, commentIds),
  ]);
  const now = new Date().toISOString();
  const visible = !spot.hidden_at;
  const authorName = spot.author?.display_name ?? spot.author?.username ?? "";
  const hasPosition = spot.public_lat !== null && spot.public_lng !== null;
  const mapSpot = exact
    ? { id: spot.id, name: spot.name, lat: exact.lat, lng: exact.lng, approx: false }
    : hasPosition
      ? { id: spot.id, name: spot.name, lat: Number(spot.public_lat), lng: Number(spot.public_lng), approx: spot.hide_exact }
      : null;
  const fmt = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 5 });
  const rating = spot.rating_avg === null ? null : Number(spot.rating_avg);

  return (
    <div className="animate-fade-up space-y-6">
      <Link href="/spots" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>

      <header className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="muted">{t(`terrain.${spot.terrain as "field"}`)}</Badge>
          <AccessBadge access={spot.access} />
          {spot.hide_exact && <Badge variant="muted">{t("approxShort")}</Badge>}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{spot.name}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          {spot.author && (
            <Link href={`/u/${spot.author.username}`} className="inline-flex items-center gap-2 hover:text-foreground">
              <Avatar src={avatarUrl(supabaseUrl, spot.author.avatar_path)} name={authorName} className="size-6" />
              {authorName}
              <RankBadge points={spot.author.points} />
            </Link>
          )}
          <span>
            {t("added")} <TimeAgo date={spot.created_at} now={now} />
            {spot.edited_at ? ` · ${t("edited")}` : ""}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Stars value={rating} />
            {rating !== null ? t("ratingValue", { avg: rating.toFixed(1), count: spot.rating_count }) : t("noRating")}
          </span>
        </div>
        {user && !isAuthor && visible && <RatingWidget buildId={spot.id} initial={state.rating} kind="spot" />}
        {isAuthor && visible && (
          <p className="max-w-2xl text-xs text-muted-foreground" data-testid="rating-own-note">
            {tRate("ownSpot")}
          </p>
        )}
        {!user && visible && (
          <Link href={{ pathname: "/auth/login", query: { next: `/spots/${spot.id}` } }} className="inline-block text-sm text-accent hover:underline">
            {tRate("login")}
          </Link>
        )}
        <SpotActions spotId={spot.id} isAuthor={isAuthor} loggedIn={!!user} bookmarked={state.bookmarked} />
      </header>

      {spot.hidden_at && (
        <Alert variant="warning">
          {t("hidden")}
          {spot.hidden_reason ? ` ${t("hiddenReason", { reason: spot.hidden_reason })}` : ""}
        </Alert>
      )}
      <LegalDisclaimer />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          {mapSpot ? (
            <div className="space-y-2">
              <SpotMapLazy spot={mapSpot} className="h-72 sm:h-96" />
              <p className="flex items-start gap-2 text-xs text-muted-foreground" data-testid="spot-position-note">
                {isAuthor ? (
                  <>
                    <LocateFixed className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    {spot.hide_exact ? t("positionAuthorHidden") : t("positionAuthorPublic")}
                  </>
                ) : spot.hide_exact ? (
                  <>
                    <EyeOff className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    {t("positionApprox")}
                  </>
                ) : (
                  t("positionExact")
                )}
              </p>
            </div>
          ) : (
            <Alert variant="info">{t("noPosition")}</Alert>
          )}

          {spot.media.length > 0 && (
            <section aria-label={t("photos")} className="grid gap-2 sm:grid-cols-2" data-testid="spot-gallery">
              {spot.media.map((m, i) => (
                // eslint-disable-next-line @next/next/no-img-element -- pliki z Supabase Storage
                <img
                  key={m.id}
                  src={publicStorageUrl(supabaseUrl, SPOT_MEDIA_BUCKET, m.path)}
                  alt=""
                  width={m.width ?? undefined}
                  height={m.height ?? undefined}
                  loading={i === 0 ? "eager" : "lazy"}
                  decoding="async"
                  className={`w-full rounded-lg border border-border object-cover ${i === 0 && spot.media.length % 2 === 1 ? "sm:col-span-2" : ""}`}
                />
              ))}
            </section>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{t("description")}</CardTitle>
            </CardHeader>
            <CardContent>
              {spot.description ? <UserText text={spot.description} className="text-sm" /> : <p className="text-sm text-muted-foreground">{t("noDescription")}</p>}
            </CardContent>
          </Card>

          <Card className="p-4 md:p-5">
            <CommentsSection
              target={{ spotId: spot.id }}
              path={`/spots/${spot.id}`}
              threads={threadComments(comments)}
              viewerId={user?.id ?? null}
              reactions={myCommentReactions}
              reactionCounts={reactionCounts}
              supabaseUrl={supabaseUrl}
              now={now}
              canComment={visible}
            />
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <Card>
            <CardHeader>
              <CardTitle>{t("info")}</CardTitle>
            </CardHeader>
            <dl className="divide-y divide-border border-t border-border" data-testid="spot-info">
              <SpecRow label={t("fields.terrain")}>{t(`terrain.${spot.terrain as "field"}`)}</SpecRow>
              <SpecRow label={t("fields.access")}>{t(`access.${spot.access as "public"}`)}</SpecRow>
              <SpecRow label={t("fields.obstacles")}>{spot.obstacles ? <UserText text={spot.obstacles} /> : "–"}</SpecRow>
              {mapSpot && (
                <SpecRow label={mapSpot.approx ? t("fields.positionApprox") : t("fields.position")}>
                  <span className="tabular-nums">{`${fmt(mapSpot.lat)}, ${fmt(mapSpot.lng)}`}</span>
                </SpecRow>
              )}
            </dl>
            <p className="px-4 py-3 text-xs text-muted-foreground">{t("accessHint")}</p>
          </Card>
        </aside>
      </div>
    </div>
  );
}
