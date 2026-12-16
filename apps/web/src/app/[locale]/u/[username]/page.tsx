import { USERNAME_PATTERN } from "@fpv/core";
import { avatarUrl, getProfileByUsername } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import { CalendarDays, Gauge, MapPin, Wind } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

// Zależy od sesji użytkownika (cookies): zawsze renderowane na żądanie.
export const dynamic = "force-dynamic";

const loadProfile = cache(async (username: string) => {
  if (!USERNAME_PATTERN.test(username)) return null;
  const supabase = await createClient();
  if (!supabase) return null;
  return getProfileByUsername(supabase, username);
});

export async function generateMetadata({ params }: PageProps<"/[locale]/u/[username]">): Promise<Metadata> {
  const { username } = await params;
  const profile = await loadProfile(username.toLowerCase());
  if (!profile) return {};
  return { title: profile.display_name ?? `@${profile.username}`, description: profile.bio ?? undefined };
}

export default async function PublicProfilePage({ params }: PageProps<"/[locale]/u/[username]">) {
  const { locale, username } = await params;
  setRequestLocale(locale as Locale);
  const profile = await loadProfile(username.toLowerCase());
  if (!profile) notFound();
  const t = await getTranslations();
  const format = await getFormatter();
  const { user } = await getCurrentUser();
  const isSelf = user?.id === profile.id;
  const name = profile.display_name ?? profile.username;
  const env = getSupabaseEnv()!;

  // Treści (buildy, posty, obserwujący) pojawią się wraz z kolejnymi modułami.
  const upcoming = [
    { key: "builds", stage: 4 },
    { key: "posts", stage: 3 },
    { key: "followers", stage: 3 },
    { key: "saved", stage: 3 },
  ] as const;

  return (
    <div className="animate-fade-up space-y-6">
      <section className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-6 md:flex-row md:items-center md:p-8">
        <Avatar src={avatarUrl(env.url, profile.avatar_path)} name={name} className="size-24 text-3xl" />
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <h1 className="truncate text-2xl font-semibold tracking-tight md:text-3xl">{name}</h1>
            <p className="text-muted-foreground">@{profile.username}</p>
          </div>
          {profile.bio && <p className="max-w-2xl whitespace-pre-line text-sm">{profile.bio}</p>}
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
            {profile.location && (
              <li className="flex items-center gap-1.5">
                <MapPin className="size-4" aria-hidden />
                {profile.location}
              </li>
            )}
            {profile.experience_level && (
              <li className="flex items-center gap-1.5">
                <Gauge className="size-4" aria-hidden />
                {t(`domain.experience.${profile.experience_level as "beginner"}`)}
              </li>
            )}
            {profile.favorite_style && (
              <li className="flex items-center gap-1.5">
                <Wind className="size-4" aria-hidden />
                {t(`domain.style.${profile.favorite_style as "freestyle"}`)}
              </li>
            )}
            <li className="flex items-center gap-1.5">
              <CalendarDays className="size-4" aria-hidden />
              {t("profile.joined", { date: format.dateTime(new Date(profile.created_at), { month: "long", year: "numeric" }) })}
            </li>
          </ul>
        </div>
        {isSelf && (
          <Button asChild variant="secondary">
            <Link href="/settings/profile">{t("profile.edit")}</Link>
          </Button>
        )}
      </section>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {upcoming.map((s) => (
          <Card key={s.key}>
            <CardHeader>
              <CardTitle>{t(`profile.sections.${s.key}`)}</CardTitle>
            </CardHeader>
            <CardContent>
              <Badge variant="muted">{t("dashboard.availableFrom", { stage: s.stage })}</Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
