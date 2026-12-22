import { USERNAME_PATTERN } from "@fpv/core";
import { avatarUrl, getProfileByUsername, listFollows } from "@fpv/db";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { RankBadge } from "@/modules/ranks/rank-badge";

/** Lista obserwujących albo obserwowanych danego profilu. */
export async function FollowListPage({ username, direction }: { username: string; direction: "followers" | "following" }) {
  const name = username.toLowerCase();
  if (!USERNAME_PATTERN.test(name)) notFound();
  const supabase = await createClient();
  const env = getSupabaseEnv();
  if (!supabase || !env) notFound();
  const profile = await getProfileByUsername(supabase, name);
  if (!profile) notFound();
  const t = await getTranslations("community.follow");
  const people = await listFollows(supabase, profile.id, direction);

  return (
    <div className="animate-fade-up mx-auto max-w-2xl space-y-5">
      <Link href={`/u/${profile.username}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />@{profile.username}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t(direction)}</h1>
      {people.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          {direction === "followers" ? t("emptyFollowers") : t("emptyFollowing")}
        </Card>
      ) : (
        <ul className="space-y-2" data-testid="follow-list">
          {people.map((p) => (
            <li key={p.id}>
              <Link href={`/u/${p.username}`} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3 hover:bg-surface-2">
                <Avatar src={avatarUrl(env.url, p.avatar_path)} name={p.display_name ?? p.username} />
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-medium">
                    <span className="truncate">{p.display_name ?? p.username}</span>
                    <RankBadge points={p.points} />
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">@{p.username}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
