import { CREW_RADII, normalizeCity, parseCrewRadius } from "@fpv/core";
import { avatarUrl, getMyCrew, getProfileById, listCrew, searchCities } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import { MapPin, MessageSquare } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { CrewForm } from "@/modules/crew/crew-form";
import { RankBadge } from "@/modules/ranks/rank-badge";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("crew");
  return { title: t("title"), description: t("subtitle") };
}

/** Miasto z opisowego pola „Lokalizacja” w profilu: tylko podpowiedź w formularzu, użytkownik ją zatwierdza. */
async function suggestCity(supabase: Parameters<typeof searchCities>[0], userId: string) {
  const first = (await getProfileById(supabase, userId))?.location?.split(/[,(/]/)[0] ?? "";
  const wanted = normalizeCity(first);
  const cities = await searchCities(supabase, wanted);
  return cities.find((c) => normalizeCity(c.name) === wanted) ?? null;
}

export default async function CrewPage({ params, searchParams }: PageProps<"/[locale]/crew">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("crew");
  const td = await getTranslations("domain");
  const { supabase, user } = await getCurrentUser();
  const env = getSupabaseEnv();

  const header = (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
    </div>
  );
  if (!supabase || !user || !env) {
    return (
      <div className="animate-fade-up mx-auto max-w-2xl space-y-5">
        {header}
        <Card className="space-y-4 p-6 text-center text-sm" data-testid="crew-guest">
          <p>{t("guest")}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href={{ pathname: "/auth/login", query: { next: "/crew" } }}>{t("login")}</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/auth/register">{t("register")}</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const mine = await getMyCrew(supabase);
  // Bez własnego miasta nie ma od czego liczyć odległości: pokazujemy całą Polskę.
  const radius = mine ? parseCrewRadius((await searchParams).r) : null;
  const [pilots, suggestion] = await Promise.all([listCrew(supabase, radius), mine ? null : suggestCity(supabase, user.id).catch(() => null)]);

  return (
    <div className="animate-fade-up mx-auto max-w-2xl space-y-5">
      {header}
      <CrewForm initial={mine} suggestion={suggestion} />
      <section className="space-y-3" aria-labelledby="crew-list-title">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="crew-list-title" className="text-lg font-semibold">
            {t("pilots")}
          </h2>
          {pilots.length > 0 && <span className="text-sm text-muted-foreground">{t("count", { count: pilots.length })}</span>}
        </div>
        {mine ? (
          <nav aria-label={t("radius")} className="flex flex-wrap gap-2" data-testid="crew-radius">
            {[...CREW_RADII, null].map((r) => (
              <Link
                key={r ?? "all"}
                href={{ pathname: "/crew", query: { r: r ?? "all" } }}
                scroll={false}
                aria-current={r === radius ? "true" : undefined}
                className={cn("rounded-full border px-3 py-1.5 text-sm", r === radius ? "border-accent bg-accent-soft text-accent" : "border-border text-muted-foreground hover:bg-surface-2")}
              >
                {r ? t("km", { km: r }) : t("all")}
              </Link>
            ))}
          </nav>
        ) : (
          pilots.length > 0 && <p className="text-sm text-muted-foreground">{t("needCity")}</p>
        )}
        {pilots.length === 0 ? (
          <Card className="space-y-3 p-6 text-center text-sm text-muted-foreground" data-testid="crew-empty">
            <p>{radius ? t("empty") : t("emptyAll")}</p>
            {radius && (
              <Button asChild size="sm" variant="secondary">
                <Link href={{ pathname: "/crew", query: { r: "all" } }}>{t("showAll")}</Link>
              </Button>
            )}
          </Card>
        ) : (
          <>
            <Alert>{t("safety")}</Alert>
            <ul className="space-y-2" data-testid="crew-list">
              {pilots.map((p) => {
                const name = p.display_name ?? p.username;
                const facts = [
                  p.experience_level && td(`experience.${p.experience_level as "beginner"}`),
                  p.favorite_style && td(`style.${p.favorite_style as "freestyle"}`),
                ].filter(Boolean);
                return (
                  <li key={p.user_id} className="space-y-2 rounded-lg border border-border bg-surface p-4">
                    <div className="flex items-center gap-3">
                      <Link prefetch={false} href={`/u/${p.username}`} className="flex min-w-0 flex-1 items-center gap-3 hover:underline">
                        <Avatar src={avatarUrl(env.url, p.avatar_path)} name={name} className="size-11" />
                        <span className="min-w-0">
                          <span className="flex items-center gap-2 font-medium">
                            <span className="truncate">{name}</span>
                            <RankBadge points={p.points} />
                          </span>
                          <span className="flex items-center gap-1 text-sm text-muted-foreground">
                            <MapPin className="size-3.5 shrink-0" aria-hidden />
                            <span className="truncate">{p.city}</span>
                            {p.distance_km !== null && (
                              <span className="shrink-0">({p.distance_km === 0 ? t("sameCity") : t("distance", { km: p.distance_km })})</span>
                            )}
                          </span>
                        </span>
                      </Link>
                      <Button asChild size="sm" variant="secondary">
                        <Link href={`/messages/${p.username}`}>
                          <MessageSquare aria-hidden />
                          {t("write")}
                        </Link>
                      </Button>
                    </div>
                    {facts.length > 0 && <p className="text-xs text-muted-foreground">{facts.join(" · ")}</p>}
                    {p.note && <p className="text-sm whitespace-pre-line break-words">{p.note}</p>}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
      <p className="text-xs text-muted-foreground">
        <a href="https://www.geonames.org" target="_blank" rel="noopener noreferrer" className="hover:underline">
          {t("source")}
        </a>
      </p>
    </div>
  );
}
