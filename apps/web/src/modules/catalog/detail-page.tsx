import { formatSpecValue, parseSpecFields } from "@fpv/core";
import { ShareButton } from "@/modules/shared/share-button";
import {
  type ComponentDetail,
  avatarUrl,
  categoryName,
  isComponentBookmarked,
  listBuildsUsingComponent,
  listComponentReviews,
} from "@fpv/db";
import { ArrowLeft, BadgeCheck, ExternalLink, Info } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { getCurrentUser } from "@/lib/supabase/server";
import { BuildCard } from "@/modules/builds/build-card";
import { CompareToggle, CompareTray } from "@/modules/builds/compare";
import { formatPln, formatRating } from "@/modules/builds/format";
import { DemoBadge, SpecRow, Stars } from "@/modules/builds/ui";
import { BookmarkButton, TimeAgo, UserText } from "@/modules/community/post-parts";
import { PartThumb } from "./part-thumb";
import { ReportReviewButton, ReviewForm } from "./reviews";
import { RankBadge } from "@/modules/ranks/rank-badge";

type Ctx = Awaited<ReturnType<typeof getCurrentUser>>;

export async function ComponentDetailPage({ component: c, ctx, supabaseUrl }: { component: ComponentDetail; ctx: Ctx; supabaseUrl: string }) {
  const t = await getTranslations("catalog");
  const locale = await getLocale();
  const { supabase, user } = ctx;
  if (!supabase) return null;

  const [reviews, builds, bookmarked] = await Promise.all([
    listComponentReviews(supabase, c.id),
    listBuildsUsingComponent(supabase, c.id),
    user ? isComponentBookmarked(supabase, user.id, c.id) : Promise.resolve(false),
  ]);
  const mine = user ? reviews.find((r) => r.author_id === user.id) : undefined;
  const visible = reviews.filter((r) => !r.hidden_at || r.author_id === user?.id);
  const fields = parseSpecFields(c.category?.spec_fields);
  const specs = (c.specs ?? {}) as Record<string, unknown>;
  const labels = { yes: t("yes"), no: t("no") };
  const lang = locale === "en" ? "en" : "pl";
  const specRows = fields
    .map((f) => ({ f, value: formatSpecValue(f, specs[f.key], locale, labels) }))
    .filter((r): r is { f: (typeof fields)[number]; value: string } => r.value !== null);
  const price = formatPln(c.price_pln, locale);
  const buildPrice = c.build_price ? formatPln(c.build_price.median, locale) : null;
  const rating = formatRating(c.rating_avg, locale);
  const now = new Date().toISOString();

  return (
    <div className="animate-fade-up space-y-6">
      <Link href="/components" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>

      <header className="flex flex-wrap items-start gap-4">
        <div className="w-full sm:w-72">
          <PartThumb part={c} size="hero" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {c.category && (
              <Link href={{ pathname: "/components", query: { category: c.category.slug } }}>
                <Badge variant="muted">{categoryName(c.category, locale)}</Badge>
              </Link>
            )}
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
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{c.name}</h1>
          <p className="text-sm text-muted-foreground">{c.manufacturer}</p>
          {/* Gwiazdki prowadzą do opinii: tam wystawia się własną ocenę. */}
          <a href="#reviews" className="inline-flex items-center gap-1.5 py-1 text-sm text-muted-foreground hover:text-foreground" data-testid="component-rating-link">
            <Stars value={rating ? Number(c.rating_avg) : null} />
            {rating ? t("rating", { avg: rating, count: c.review_count }) : t("noRating")}
            {c.status === "approved" && <span className="text-accent">{t("review.add")}</span>}
          </a>
          <div className="flex flex-wrap items-center gap-2">
            {user && <BookmarkButton targetId={c.id} initial={bookmarked} kind="component" withLabel />}
            <CompareToggle kind="components" id={c.id} />
            {c.status === "approved" && <ShareButton title={c.name} />}
          </div>
        </div>
      </header>

      {c.is_demo && (
        <Alert variant="warning" data-testid="component-demo-note">
          {t("demoNote")}
        </Alert>
      )}
      {c.from_build && !c.verified && (
        <Alert data-testid="component-from-build-note">{t("fromBuildNote")}</Alert>
      )}
      {c.status === "pending" && (
        <Alert variant="warning" data-testid="component-pending-note">
          {t("pendingNote")}
        </Alert>
      )}
      {c.status === "rejected" && (
        <Alert variant="danger" data-testid="component-rejected-note">
          {c.rejection_reason ? t("rejectedNote", { reason: c.rejection_reason }) : t("rejectedNoteNoReason")}
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("specs")}</CardTitle>
            </CardHeader>
            {specRows.length === 0 ? (
              <CardContent>
                <p className="text-sm text-muted-foreground">{t("noSpecs")}</p>
              </CardContent>
            ) : (
              <dl className="divide-y divide-border border-t border-border" data-testid="component-specs">
                {specRows.map(({ f, value }) => (
                  <SpecRow key={f.key} label={f.label[lang]}>
                    {value}
                  </SpecRow>
                ))}
              </dl>
            )}
          </Card>

          {(c.description || c.compatibility) && (
            <Card>
              <CardContent className="space-y-4 pt-5">
                {c.description && (
                  <section className="space-y-1.5">
                    <h2 className="text-sm font-semibold">{t("description")}</h2>
                    <UserText text={c.description} className="text-sm" />
                  </section>
                )}
                {c.compatibility && (
                  <section className="space-y-1.5">
                    <h2 className="text-sm font-semibold">{t("compatibility")}</h2>
                    <UserText text={c.compatibility} className="text-sm" />
                  </section>
                )}
              </CardContent>
            </Card>
          )}

          <Card id="reviews" className="scroll-mt-20">
            <CardHeader>
              <CardTitle>{t("review.title")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {c.status !== "approved" ? (
                <p className="text-sm text-muted-foreground">{t("review.notApproved")}</p>
              ) : user ? (
                <ReviewForm componentId={c.id} initial={mine ? { rating: mine.rating, body: mine.body } : null} />
              ) : (
                <Link href={{ pathname: "/auth/login", query: { next: `/components/${c.id}` } }} className="text-sm text-accent hover:underline">
                  {t("review.login")}
                </Link>
              )}
              {visible.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("review.empty")}</p>
              ) : (
                <ul className="divide-y divide-border" data-testid="review-list">
                  {visible.map((r) => {
                    const name = r.author?.display_name ?? r.author?.username ?? "";
                    return (
                      <li key={r.id} className="space-y-1.5 py-3" data-testid="review">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          {r.author ? (
                            <Link href={`/u/${r.author.username}`} className="inline-flex items-center gap-2 font-medium hover:text-accent">
                              <Avatar src={avatarUrl(supabaseUrl, r.author.avatar_path)} name={name} className="size-6" />
                              {name}
                              <RankBadge points={r.author.points} />
                            </Link>
                          ) : null}
                          <Stars value={r.rating} />
                          <span className="text-xs text-muted-foreground">
                            <TimeAgo date={r.created_at} now={now} />
                          </span>
                          {r.hidden_at && <Badge variant="warning">{t("review.hidden")}</Badge>}
                          {user && r.author_id !== user.id && !r.hidden_at && (
                            <span className="ml-auto">
                              <ReportReviewButton reviewId={r.id} />
                            </span>
                          )}
                        </div>
                        {r.body && <UserText text={r.body} className="text-sm" />}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <Card>
            <dl className="divide-y divide-border">
              <SpecRow label={t("price")}>
                <span data-testid="component-price">
                  {price ? t("priceValue", { value: price }) : buildPrice ? t("priceFromBuilds", { value: buildPrice }) : t("noPrice")}
                </span>
                {!price && buildPrice && c.build_price && (
                  <span className="mt-1 block text-xs font-normal text-muted-foreground" data-testid="component-build-price-note">
                    {t("priceFromBuildsNote", { count: c.build_price.count })}
                  </span>
                )}
              </SpecRow>
              <SpecRow label={t("manufacturer")}>{c.manufacturer}</SpecRow>
              <SpecRow label={t("category")}>{categoryName(c.category, locale) || "–"}</SpecRow>
              <SpecRow label={t("dataSource")}>
                {c.verified ? t("sourceEditorial") : c.from_build ? t("sourceBuild") : c.created_by && !c.is_demo ? t("sourceCommunity") : "–"}
              </SpecRow>
            </dl>
            {c.source_url && (
              <a
                href={c.source_url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="flex items-center gap-2 border-t border-border px-4 py-3 text-sm font-medium text-accent hover:underline"
                data-testid="component-source"
              >
                <ExternalLink className="size-4 shrink-0" aria-hidden />
                {t("sourceLink")}
              </a>
            )}
            <p className="flex gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {t("disclaimer")}
            </p>
          </Card>
        </aside>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("usedIn")}</h2>
        {builds.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("usedInEmpty")}</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="used-in-builds">
            {builds.map((b) => (
              <li key={b.id}>
                <BuildCard build={b} supabaseUrl={supabaseUrl} showCompare={false} />
              </li>
            ))}
          </ul>
        )}
      </section>
      <CompareTray kind="components" />
    </div>
  );
}
