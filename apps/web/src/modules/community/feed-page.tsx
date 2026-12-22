import {
  COMMUNITY_LIMITS,
  FEED_SORTS,
  USER_POST_CATEGORIES,
  decodeFeedCursor,
  encodeFeedCursor,
} from "@fpv/core";
import { getFolloweeIds, listPosts } from "@fpv/db";
import { Bell, MessageSquare, Bookmark, Search } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { PostCard } from "./post-card";
import { PostComposer } from "./post-composer-lazy";
import { loadViewer } from "./server";

type Search = { tab?: string; cat?: string; sort?: string; cursor?: string; page?: string };

function pick<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  return allowed.includes(value as T) ? (value as T) : undefined;
}

export async function CommunityFeedPage({ searchParams }: { searchParams: Search }) {
  const t = await getTranslations("community");
  const tm = await getTranslations("messages");
  const locale = await getLocale();
  const { supabase, user } = await getCurrentUser();
  const env = getSupabaseEnv();
  if (!supabase || !env) return null;

  const tab = searchParams.tab === "following" && user ? "following" : "all";
  const category = pick(searchParams.cat, USER_POST_CATEGORIES);
  const sort = pick(searchParams.sort, FEED_SORTS) ?? "new";
  const page = Math.max(0, Math.min(50, Number.parseInt(searchParams.page ?? "0", 10) || 0));
  const cursor = sort === "new" ? decodeFeedCursor(searchParams.cursor) : null;

  const authorIds = tab === "following" && user ? await getFolloweeIds(supabase, user.id) : null;
  const { posts, hasMore } = await listPosts(supabase, {
    category,
    authorIds,
    sort,
    cursor,
    page,
    limit: COMMUNITY_LIMITS.pageSize,
    topWindowDays: COMMUNITY_LIMITS.topWindowDays,
  });
  const viewer = await loadViewer(supabase, user?.id ?? null, posts.map((p) => p.id));
  const now = new Date().toISOString();

  const query = (over: Partial<Search>) => {
    const q: Record<string, string> = {};
    const merged = { tab: tab === "all" ? undefined : tab, cat: category, sort: sort === "new" ? undefined : sort, ...over };
    for (const [k, v] of Object.entries(merged)) if (v) q[k] = v;
    return { pathname: "/community" as const, query: q };
  };
  const last = posts.at(-1);
  const nextHref =
    hasMore && last
      ? sort === "new"
        ? query({ cursor: encodeFeedCursor(last.published_at ?? last.created_at, last.id) })
        : query({ page: String(page + 1) })
      : null;

  return (
    <div className="animate-fade-up grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-5">
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </header>

        {user ? (
          <PostComposer />
        ) : (
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-muted-foreground">{t("loginToPost")}</p>
            <Button asChild size="sm">
              <Link href={{ pathname: "/auth/login", query: { next: "/community" } }}>{t("composer.submit")}</Link>
            </Button>
          </Card>
        )}

        <nav aria-label={t("filter.label")} className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Pill href={query({ tab: undefined, cursor: undefined, page: undefined })} active={tab === "all"}>
              {t("tabs.all")}
            </Pill>
            {user && (
              <Pill href={query({ tab: "following", cursor: undefined, page: undefined })} active={tab === "following"}>
                {t("tabs.following")}
              </Pill>
            )}
            <span className="mx-1 h-5 w-px bg-border" aria-hidden />
            {FEED_SORTS.map((s) => (
              <Pill key={s} href={query({ sort: s === "new" ? undefined : s, cursor: undefined, page: undefined })} active={sort === s}>
                {t(`sort.${s}`)}
              </Pill>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Pill href={query({ cat: undefined, cursor: undefined, page: undefined })} active={!category} small>
              {t("filter.all")}
            </Pill>
            {USER_POST_CATEGORIES.map((c) => (
              <Pill key={c} href={query({ cat: c, cursor: undefined, page: undefined })} active={category === c} small>
                {t(`categories.${c}`)}
              </Pill>
            ))}
          </div>
        </nav>

        {posts.length === 0 ? (
          <Card className="p-6 text-center text-sm text-muted-foreground">{tab === "following" ? t("emptyFollowing") : t("empty")}</Card>
        ) : (
          <ul className="space-y-4" data-testid="feed">
            {posts.map((p, i) => (
              <li key={p.id}>
                <PostCard post={p} viewer={viewer} supabaseUrl={env.url} now={now} priority={i === 0} />
              </li>
            ))}
          </ul>
        )}
        {nextHref && (
          <div className="flex justify-center">
            <Button asChild variant="secondary">
              <Link href={nextHref}>{sort === "new" ? t("loadMore") : t("nextPage")}</Link>
            </Button>
          </div>
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <Card>
          <CardContent className="space-y-3 pt-5">
            <CardTitle>{t("searchUsers")}</CardTitle>
            <form action={`/${locale}/community/users`} className="flex gap-2" role="search">
              <Input name="q" aria-label={t("users.placeholder")} placeholder={t("users.placeholder")} minLength={2} maxLength={40} />
              <Button type="submit" size="icon" variant="secondary" aria-label={t("users.submit")}>
                <Search aria-hidden />
              </Button>
            </form>
          </CardContent>
        </Card>
        {user && (
          <Card className="p-2">
            <Link href="/community/saved" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-surface-2">
              <Bookmark className="size-4 text-muted-foreground" aria-hidden />
              {t("saved")}
            </Link>
            <Link href="/messages" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-surface-2">
              <MessageSquare className="size-4 text-muted-foreground" aria-hidden />
              {tm("title")}
            </Link>
            <Link href="/community/notifications" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-surface-2">
              <Bell className="size-4 text-muted-foreground" aria-hidden />
              {t("notifications")}
            </Link>
          </Card>
        )}
      </aside>
    </div>
  );
}

function Pill({
  href,
  active,
  small,
  children,
}: {
  href: { pathname: "/community"; query: Record<string, string> };
  active: boolean;
  small?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-full border px-3 font-medium transition-colors",
        small ? "py-1 text-xs" : "py-1.5 text-sm",
        active ? "border-accent/40 bg-accent-soft text-accent" : "border-border text-muted-foreground hover:bg-surface-2 hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}
