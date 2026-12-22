import { RANKS, rankFromDetail } from "@fpv/core";
import { avatarUrl, listNotifications } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Link, redirect } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { MarkAllRead } from "@/modules/community/mark-all-read";
import { RankIcon } from "@/modules/ranks/rank-badge";
import { PushOffer } from "@/modules/settings/push-manager";
import { TimeAgo } from "@/modules/community/post-parts";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("community.notificationsPage");
  return { title: t("title"), robots: { index: false } };
}

export default async function NotificationsPage({ params }: PageProps<"/[locale]/community/notifications">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const { supabase, user } = await getCurrentUser();
  const env = getSupabaseEnv();
  if (!supabase || !user || !env) {
    return redirect({ href: { pathname: "/auth/login", query: { next: "/community/notifications" } }, locale: locale as Locale });
  }
  const t = await getTranslations("community.notificationsPage");
  const tr = await getTranslations("ranks");
  const items = await listNotifications(supabase, user.id);
  const unread = items.filter((n) => !n.read_at).length;
  const now = new Date().toISOString();

  return (
    <div className="animate-fade-up mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">{t("unread", { count: unread })}</p>
        </div>
        {unread > 0 && <MarkAllRead />}
      </div>
      <PushOffer />
      {items.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">{t("empty")}</Card>
      ) : (
        <ul className="space-y-2" data-testid="notification-list">
          {items.map((n) => {
            const actorName = n.actor?.display_name ?? n.actor?.username ?? t("someone");
            const rank = n.type === "rank" ? rankFromDetail(n.detail) : null;
            const href =
              rank
                ? "/ranks"
                : n.component_id && (n.type === "component_approved" || n.type === "component_rejected")
                ? `/components/${n.component_id}`
                : n.type === "removed"
                ? n.detail === "profile"
                  ? "/settings/profile"
                  : "/community"
                : (n.type === "follow" || n.type === "new_user") && n.actor
                ? `/u/${n.actor.username}`
                : n.post_id
                  ? `/community/post/${n.post_id}`
                  : n.build_id
                    ? `/builds/${n.build_id}`
                    : n.article
                      ? `/knowledge/${n.article.slug}`
                      : n.spot_id
                        ? `/spots/${n.spot_id}`
                        : "/community";
            // Komentarze pod buildami, artykułami i miejscówkami mają osobny tekst („Twój build” itd.).
            const suffix = n.build_id ? "Build" : n.article_id ? "Article" : n.spot_id ? "Spot" : "";
            const typeKey =
              n.type === "removed"
                ? `removed_${n.detail ?? "post"}`
                : n.type === "mention" && n.comment_id
                  ? "mentionComment"
                : suffix && (n.type === "comment" || n.type === "moderation")
                  ? `${n.type}${suffix}`
                  : n.type;
            return (
              <li key={n.id}>
                <Link
                  href={href}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border p-3 hover:bg-surface-2",
                    n.read_at ? "border-border bg-surface" : "border-accent/40 bg-accent-soft/40",
                  )}
                  data-unread={!n.read_at || undefined}
                >
                  {rank ? (
                    <RankIcon level={RANKS.findIndex((r) => r.key === rank)} className="size-9" />
                  ) : (
                    <Avatar src={avatarUrl(env.url, n.actor?.avatar_path ?? null)} name={actorName} className="size-9" />
                  )}
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block text-sm">{t(`types.${typeKey as "follow"}`, { actor: actorName, rank: rank ? tr(`names.${rank}`) : "" })}</span>
                    {n.post && <span className="block truncate text-xs text-muted-foreground">{n.post.body}</span>}
                    {n.build && <span className="block truncate text-xs text-muted-foreground">{n.build.name}</span>}
                    {n.article && <span className="block truncate text-xs text-muted-foreground">{n.article.title}</span>}
                    {n.spot && <span className="block truncate text-xs text-muted-foreground">{n.spot.name}</span>}
                    {n.component && <span className="block truncate text-xs text-muted-foreground">{n.component.name}</span>}
                    <span className="block text-xs text-muted-foreground">
                      <TimeAgo date={n.created_at} now={now} />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
