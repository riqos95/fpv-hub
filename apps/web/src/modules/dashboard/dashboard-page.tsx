import { TECHLAB_CALCULATORS, type TechlabCalculator } from "@fpv/core";
import {
  Activity,
  ArrowRight,
  Battery,
  BatteryCharging,
  BookOpen,
  Clock,
  Coins,
  Cpu,
  Gauge,
  Megaphone,
  MessageSquare,
  Play,
  MonitorPlay,
  Radio,
  Scale,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { formatPln, formatRating } from "@/modules/builds/format";
import { DemoBadge, Stars } from "@/modules/builds/ui";
import { CategoryIcon } from "@/modules/catalog/icons";
import { getModule } from "@/modules/registry";
import { StartCard } from "@/modules/onboarding/start-card";
import { Greeting } from "./greeting";
import type { ModuleId } from "@/modules/types";

const CALCULATOR_ICONS: Record<TechlabCalculator, LucideIcon> = {
  flight_time: Clock,
  battery: Battery,
  weight: Scale,
  cost: Coins,
  kv_propulsion: Gauge,
  vtx_power: Radio,
  video_systems: MonitorPlay,
};

type EmptyKey = "latestPosts" | "popularBuilds" | "newComponents" | "featuredGuides" | "activity" | "news";

/** Sekcja dashboardu. Do czasu uruchomienia modułu pokazuje uczciwy stan pusty. */
function FeedSection({
  section,
  icon: Icon,
  moduleId,
  stage,
  className,
}: {
  section: EmptyKey;
  icon: LucideIcon;
  moduleId?: ModuleId;
  stage: number;
  className?: string;
}) {
  const t = useTranslations("dashboard");
  const mod = moduleId ? getModule(moduleId) : undefined;
  return (
    <Card className={className} data-testid={`section-${section}`}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="size-4 text-accent" aria-hidden />
          {t(`sections.${section}`)}
        </CardTitle>
        {mod?.ready && (
          <Link href={mod.href} className="text-xs font-medium text-accent hover:underline">
            {t("seeAll")}
          </Link>
        )}
      </CardHeader>
      <CardContent>
        <EmptyState badge={t("availableFrom", { stage })}>{t(`empty.${section}`)}</EmptyState>
      </CardContent>
    </Card>
  );
}

function EmptyState({ children, badge }: { children: ReactNode; badge: string }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-border bg-background/40 p-4">
      <p className="text-sm text-muted-foreground">{children}</p>
      <Badge variant="muted">{badge}</Badge>
    </div>
  );
}

export type DashboardPost = {
  id: string;
  body: string;
  category: string;
  author: string;
  username: string | null;
  comments: number;
  reactions: number;
  /** Adres pierwszego zdjęcia posta albo null. */
  thumbnail: string | null;
  hasVideo: boolean;
  videoPreview?: string | null;
};
export type DashboardActivity = { posts7d: number; comments7d: number; members: number };

/**
 * Karta „Aktywność społeczności” (posty i komentarze z 7 dni, liczba członków).
 * Ukryta na start: przy małej liczbie użytkowników zera mogą zniechęcać do rejestracji.
 * Zmień na true, gdy społeczność urośnie.
 */
export const SHOW_COMMUNITY_ACTIVITY = false;
export type DashboardBuild = {
  id: string;
  name: string;
  category: string;
  cost: number | null;
  ratingAvg: number | null;
  ratingCount: number;
  isDemo: boolean;
  thumbnail: string | null;
};
export type DashboardGuide = { slug: string; title: string; category: string; isDemo: boolean };
export type DashboardNews = { id: string; title: string; body: string; linkUrl: string | null; publishedAt: string };
export type DashboardComponent = {
  id: string;
  name: string;
  manufacturer: string;
  category: string;
  icon: string | null;
  price: number | null;
  /** Cena to mediana z buildów (brak ceny katalogowej). */
  priceFromBuilds?: boolean;
  isDemo: boolean;
};

/** Nagłówek sekcji z listą i linkiem „Zobacz wszystko”. */
function ListCard({
  section,
  icon: Icon,
  href,
  empty,
  emptyCta,
  className,
  children,
}: {
  section: EmptyKey;
  icon: LucideIcon;
  href: string;
  empty: boolean;
  emptyCta: string;
  className?: string;
  children: ReactNode;
}) {
  const t = useTranslations("dashboard");
  return (
    <Card className={className} data-testid={`section-${section}`}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="size-4 text-accent" aria-hidden />
          {t(`sections.${section}`)}
        </CardTitle>
        <Link href={href} className="text-xs font-medium text-accent hover:underline">
          {t("seeAll")}
        </Link>
      </CardHeader>
      <CardContent>
        {empty ? (
          <div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-border bg-background/40 p-4">
            <p className="text-sm text-muted-foreground">{t(`empty.${section}`)}</p>
            <Button asChild size="sm" variant="secondary">
              <Link href={href}>{emptyCta}</Link>
            </Button>
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

function PopularBuilds({ builds }: { builds: DashboardBuild[] }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <ListCard section="popularBuilds" icon={Wrench} href="/builds" empty={builds.length === 0} emptyCta={t("dashboard.goToBuilds")}>
      <ul className="divide-y divide-border [&>li:first-child>a]:pt-0">
        {builds.map((b) => {
          const cost = formatPln(b.cost, locale);
          const rating = formatRating(b.ratingAvg, locale);
          return (
            <li key={b.id}>
              <Link prefetch={false} href={`/builds/${b.id}`} className="flex items-start gap-3 py-3 hover:text-accent" data-testid="popular-build">
                <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-surface-2 text-muted-foreground">
                  {b.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element -- pliki z Supabase Storage
                    <img src={b.thumbnail} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                  ) : (
                    <Wrench className="size-6" aria-hidden />
                  )}
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="line-clamp-1 text-sm font-medium">{b.name}</span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>{t(`domain.droneCategory.${b.category as "5inch"}`)}</span>
                    <span>{cost ? t("builds.costValue", { value: cost }) : t("builds.costNone")}</span>
                    <span className="inline-flex items-center gap-1">
                      <Stars value={b.ratingAvg} />
                      {rating ? `${rating} (${b.ratingCount})` : t("builds.noRating")}
                    </span>
                    {b.isDemo && <DemoBadge label={t("builds.demo")} />}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </ListCard>
  );
}

function NewComponents({ components }: { components: DashboardComponent[] }) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <ListCard
      section="newComponents"
      icon={Cpu}
      href="/components"
      empty={components.length === 0}
      emptyCta={t("dashboard.goToComponents")}
      className="xl:col-span-2"
    >
      <ul className="grid gap-2 sm:grid-cols-2">
        {components.map((c) => {
          const price = formatPln(c.price, locale);
          return (
            <li key={c.id}>
              <Link
                prefetch={false} href={`/components/${c.id}`}
                className="flex h-full items-start gap-3 rounded-md border border-border bg-background/40 p-3 transition-colors hover:border-accent/50"
                data-testid="new-component"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-2 text-muted-foreground">
                  <CategoryIcon name={c.icon} className="size-4" />
                </span>
                <span className="min-w-0 space-y-0.5">
                  <span className="line-clamp-1 text-sm font-medium">{c.name}</span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>{c.category}</span>
                    <span>{price ? t(c.priceFromBuilds ? "catalog.priceFromBuilds" : "catalog.priceValue", { value: price }) : t("catalog.noPrice")}</span>
                    {c.isDemo && <DemoBadge label={t("catalog.demo")} />}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </ListCard>
  );
}

/** Miniaturka posta: pierwsze zdjęcie albo znak filmu; posty bez mediów nie mają miniaturki. */
function PostThumb({ post }: { post: DashboardPost }) {
  if (!post.thumbnail && !post.hasVideo) return null;
  return (
    <span className="relative size-16 shrink-0 overflow-hidden rounded-md border border-border bg-surface-2">
      {post.thumbnail ? (
        // eslint-disable-next-line @next/next/no-img-element -- pliki z Supabase Storage, bez płatnej optymalizacji obrazów
        <img
          src={post.thumbnail}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
          data-testid="latest-post-thumb"
        />
      ) : post.videoPreview ? (
        <video
          src={`${post.videoPreview}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          tabIndex={-1}
          aria-hidden
          className="pointer-events-none size-full object-cover"
          data-testid="latest-post-video-thumb"
        />
      ) : null}
      {post.hasVideo ? (
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-7 place-items-center rounded-full bg-background/80">
            <Play className="size-3.5 fill-current" aria-hidden />
          </span>
        </span>
      ) : null}
    </span>
  );
}

function LatestPosts({ posts }: { posts: DashboardPost[] }) {
  const t = useTranslations();
  return (
    <Card className="xl:col-span-2" data-testid="section-latestPosts">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="size-4 text-accent" aria-hidden />
          {t("dashboard.sections.latestPosts")}
        </CardTitle>
        <Link href="/community" className="text-xs font-medium text-accent hover:underline">
          {t("dashboard.seeAll")}
        </Link>
      </CardHeader>
      <CardContent>
        {posts.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-border bg-background/40 p-4">
            <p className="text-sm text-muted-foreground">{t("dashboard.empty.latestPosts")}</p>
            <Button asChild size="sm" variant="secondary">
              <Link href="/community">{t("dashboard.goToCommunity")}</Link>
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-border [&>li:first-child>a]:pt-0">
            {posts.map((p) => (
              <li key={p.id}>
                <Link
                  prefetch={false} href={`/community/post/${p.id}`}
                  className="flex items-start gap-3 py-3 hover:text-accent"
                  data-testid="latest-post"
                >
                  <PostThumb post={p} />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="line-clamp-2 text-sm">{p.body}</span>
                    <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                      <span>{p.author}</span>
                      <span>{t(`community.categories.${p.category as "discussion"}`)}</span>
                      <span>{t("community.comments", { count: p.comments })}</span>
                      <span>{t("community.reactions", { count: p.reactions })}</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function ActivityCard({ activity }: { activity: DashboardActivity }) {
  const t = useTranslations("dashboard");
  const items = [
    { key: "posts7d", value: activity.posts7d },
    { key: "comments7d", value: activity.comments7d },
    { key: "members", value: activity.members },
  ] as const;
  return (
    <Card data-testid="section-activity">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="size-4 text-accent" aria-hidden />
          {t("sections.activity")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-3 gap-2 text-center">
          {items.map((i) => (
            <div key={i.key} className="rounded-md border border-border bg-background/40 p-3">
              <dt className="text-xs text-muted-foreground">{t(`activityStats.${i.key}`)}</dt>
              <dd className="text-xl font-semibold tabular-nums">{i.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

function FeaturedGuides({ guides }: { guides: DashboardGuide[] }) {
  const t = useTranslations();
  return (
    <ListCard section="featuredGuides" icon={BookOpen} href="/knowledge" empty={guides.length === 0} emptyCta={t("dashboard.goToKnowledge")}>
      <ul className="divide-y divide-border [&>li:first-child>a]:pt-0">
        {guides.map((g) => (
          <li key={g.slug}>
            <Link prefetch={false} href={`/knowledge/${g.slug}`} className="flex flex-col gap-1 py-3 hover:text-accent" data-testid="featured-guide">
              <span className="line-clamp-1 text-sm font-medium">{g.title}</span>
              <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {g.category && <span>{g.category}</span>}
                {g.isDemo && <DemoBadge label={t("knowledge.demo")} />}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </ListCard>
  );
}

function NewsCard({ news }: { news: DashboardNews[] }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Europe/Warsaw" });
  return (
    <Card data-testid="section-news">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Megaphone className="size-4 text-accent" aria-hidden />
          {t("sections.news")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {news.length === 0 ? (
          <p className="rounded-md border border-dashed border-border bg-background/40 p-4 text-sm text-muted-foreground">{t("empty.news")}</p>
        ) : (
          <ul className="space-y-4">
            {news.map((n) => (
              <li key={n.id} className="space-y-1" data-testid="news-entry">
                <p className="text-xs text-muted-foreground">{fmt.format(new Date(n.publishedAt))}</p>
                <p className="text-sm font-medium">{n.title}</p>
                <p className="whitespace-pre-line text-sm text-muted-foreground">{n.body}</p>
                {n.linkUrl && (
                  <a href={n.linkUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex text-xs font-medium text-accent hover:underline">
                    {t("newsLink")}
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function DashboardPage({
  latestPosts,
  activity,
  popularBuilds,
  newComponents,
  guides,
  news,
}: {
  latestPosts: DashboardPost[] | null;
  activity: DashboardActivity | null;
  popularBuilds: DashboardBuild[] | null;
  newComponents: DashboardComponent[] | null;
  guides: DashboardGuide[] | null;
  news: DashboardNews[] | null;
}) {
  const t = useTranslations();

  return (
    <div className="space-y-6">
      <section className="animate-fade-up relative overflow-hidden rounded-xl border border-border bg-surface p-6 md:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-accent/25 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-28 left-1/3 size-64 rounded-full bg-danger/10 blur-3xl"
        />
        <div className="relative max-w-2xl space-y-3">
          <Greeting />
          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild>
              <Link href="/techlab">
                <BatteryCharging aria-hidden />
                {t("dashboard.ctaTechlab")}
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/builds">
                {t("dashboard.ctaBuilds")}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <StartCard />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="grid gap-5 lg:col-span-2 xl:grid-cols-2">
          {latestPosts ? (
            <LatestPosts posts={latestPosts} />
          ) : (
            <FeedSection section="latestPosts" icon={MessageSquare} moduleId="community" stage={3} className="xl:col-span-2" />
          )}
          {popularBuilds ? (
            <PopularBuilds builds={popularBuilds} />
          ) : (
            <FeedSection section="popularBuilds" icon={Wrench} moduleId="builds" stage={4} />
          )}
          {guides ? <FeaturedGuides guides={guides} /> : <FeedSection section="featuredGuides" icon={BookOpen} moduleId="knowledge" stage={6} />}
          {newComponents ? (
            <NewComponents components={newComponents} />
          ) : (
            <FeedSection section="newComponents" icon={Cpu} moduleId="components" stage={4} className="xl:col-span-2" />
          )}
        </div>

        <div className="grid content-start gap-5">
          <Card data-testid="section-calculators">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Gauge className="size-4 text-accent" aria-hidden />
                {t("dashboard.sections.calculators")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
                {TECHLAB_CALCULATORS.map((c) => {
                  const Icon = CALCULATOR_ICONS[c];
                  return (
                    <li key={c}>
                      <Link
                        href={`/techlab#${c}`}
                        className="flex h-full items-center gap-2 rounded-md border border-border bg-background/40 p-3 text-sm font-medium transition-colors hover:border-accent/50 hover:bg-accent-soft"
                      >
                        <Icon className="size-4 shrink-0 text-accent" aria-hidden />
                        <span>{t(`techlab.calculators.${c}`)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
          {news ? <NewsCard news={news} /> : <FeedSection section="news" icon={Megaphone} stage={7} />}
          {SHOW_COMMUNITY_ACTIVITY &&
            (activity ? <ActivityCard activity={activity} /> : <FeedSection section="activity" icon={Activity} moduleId="community" stage={3} />)}
        </div>
      </div>
    </div>
  );
}
