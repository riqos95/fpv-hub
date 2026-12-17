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
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getModule } from "@/modules/registry";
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
};
export type DashboardActivity = { posts7d: number; comments7d: number; members: number };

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
                  href={`/community/post/${p.id}`}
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

export function DashboardPage({ latestPosts, activity }: { latestPosts: DashboardPost[] | null; activity: DashboardActivity | null }) {
  const t = useTranslations();

  return (
    <div className="space-y-6">
      <section className="animate-fade-up relative overflow-hidden rounded-xl border border-border bg-surface p-6 md:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-accent/20 blur-3xl"
        />
        <div className="relative max-w-2xl space-y-3">
          <h1 className="text-2xl font-semibold tracking-tight md:text-4xl">{t("dashboard.welcomeTitle")}</h1>
          <p className="text-muted-foreground md:text-lg">{t("dashboard.welcomeText")}</p>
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

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="grid gap-5 lg:col-span-2 xl:grid-cols-2">
          {latestPosts ? (
            <LatestPosts posts={latestPosts} />
          ) : (
            <FeedSection section="latestPosts" icon={MessageSquare} moduleId="community" stage={3} className="xl:col-span-2" />
          )}
          <FeedSection section="popularBuilds" icon={Wrench} moduleId="builds" stage={4} />
          <FeedSection section="featuredGuides" icon={BookOpen} moduleId="knowledge" stage={6} />
          <FeedSection section="newComponents" icon={Cpu} moduleId="components" stage={4} className="xl:col-span-2" />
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
          <FeedSection section="news" icon={Megaphone} stage={7} />
          {activity ? <ActivityCard activity={activity} /> : <FeedSection section="activity" icon={Activity} moduleId="community" stage={3} />}
        </div>
      </div>
    </div>
  );
}
