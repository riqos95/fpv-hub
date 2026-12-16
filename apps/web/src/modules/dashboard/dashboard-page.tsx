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

export function DashboardPage() {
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
          <FeedSection section="latestPosts" icon={MessageSquare} moduleId="community" stage={3} className="xl:col-span-2" />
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
          <FeedSection section="activity" icon={Activity} moduleId="community" stage={3} />
        </div>
      </div>
    </div>
  );
}
