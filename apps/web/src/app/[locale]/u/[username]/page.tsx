import { USERNAME_PATTERN } from "@fpv/core";
import { avatarUrl, countPosts, getFollowCounts, getProfileByUsername, isFollowing, listPosts } from "@fpv/db";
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
import { FollowButton } from "@/modules/community/follow-button";
import { PostCard } from "@/modules/community/post-card";
import { ProfileReportButton } from "@/modules/community/profile-report-button";
import { loadViewer } from "@/modules/community/server";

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
  const { supabase, user } = await getCurrentUser();
  if (!supabase) notFound();
  const isSelf = user?.id === profile.id;
  const name = profile.display_name ?? profile.username;
  const env = getSupabaseEnv()!;

  const [counts, postCount, following, feed] = await Promise.all([
    getFollowCounts(supabase, profile.id),
    countPosts(supabase, profile.id),
    user && !isSelf ? isFollowing(supabase, user.id, profile.id) : Promise.resolve(false),
    listPosts(supabase, { authorId: profile.id, limit: 10 }),
  ]);
  const viewer = await loadViewer(supabase, user?.id ?? null, feed.posts.map((p) => p.id));
  const now = new Date().toISOString();

  // Buildy pojawią się wraz z modułem Drone Builds (etap 4).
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
          <p className="flex flex-wrap gap-x-4 text-sm">
            <span data-testid="post-count">{t("profile.postsCount", { count: postCount })}</span>
            <Link href={`/u/${profile.username}/followers`} className="hover:underline" data-testid="followers-link">
              <strong className="tabular-nums">{counts.followers}</strong> {t("community.follow.followers")}
            </Link>
            <Link href={`/u/${profile.username}/following`} className="hover:underline">
              <strong className="tabular-nums">{counts.following}</strong> {t("community.follow.following")}
            </Link>
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {isSelf && (
            <Button asChild variant="secondary">
              <Link href="/settings/profile">{t("profile.edit")}</Link>
            </Button>
          )}
          {user && !isSelf && <FollowButton userId={profile.id} initial={following} />}
          {user && !isSelf && <ProfileReportButton profileId={profile.id} />}
        </div>
      </section>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section aria-labelledby="posts-title" className="min-w-0 space-y-4">
          <h2 id="posts-title" className="text-lg font-semibold">
            {t("profile.sections.posts")}
          </h2>
          {feed.posts.length === 0 ? (
            <Card className="p-6 text-center text-sm text-muted-foreground">{t("profile.noPosts")}</Card>
          ) : (
            <ul className="space-y-4">
              {feed.posts.map((p) => (
                <li key={p.id}>
                  <PostCard post={p} viewer={viewer} supabaseUrl={env.url} now={now} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("profile.sections.builds")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Badge variant="muted">{t("dashboard.availableFrom", { stage: 4 })}</Badge>
            </CardContent>
          </Card>
          {isSelf && (
            <Card className="p-2">
              <Link href="/community/saved" className="block rounded-md px-3 py-2 text-sm hover:bg-surface-2">
                {t("profile.sections.saved")}
              </Link>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
