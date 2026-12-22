import { avatarUrl, listConversations } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link, redirect } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { TimeAgo } from "@/modules/community/post-parts";
import { PushOffer } from "@/modules/settings/push-manager";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages");
  return { title: t("title"), robots: { index: false } };
}

export default async function MessagesPage({ params }: PageProps<"/[locale]/messages">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const { supabase, user } = await getCurrentUser();
  const env = getSupabaseEnv();
  if (!supabase || !user || !env) {
    return redirect({ href: { pathname: "/auth/login", query: { next: "/messages" } }, locale: locale as Locale });
  }
  const t = await getTranslations("messages");
  const items = await listConversations(supabase);
  const now = new Date().toISOString();

  return (
    <div className="animate-fade-up mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      <PushOffer />
      {items.length === 0 ? (
        <Card className="space-y-4 p-6 text-center text-sm text-muted-foreground">
          <p>{t("empty")}</p>
          <Button asChild variant="secondary">
            <Link href="/community">{t("findPeople")}</Link>
          </Button>
        </Card>
      ) : (
        <ul className="space-y-2" data-testid="conversation-list">
          {items.map((c) => {
            const name = c.display_name ?? c.username;
            return (
              <li key={c.peer_id}>
                <Link
                  href={`/messages/${c.username}`}
                  className={cn("flex items-center gap-3 rounded-lg border p-3 hover:bg-surface-2", c.unread ? "border-accent/40 bg-accent-soft/40" : "border-border bg-surface")}
                >
                  <Avatar src={avatarUrl(env.url, c.avatar_path)} name={name} className="size-11" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-medium">{name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        <TimeAgo date={c.last_at} now={now} />
                      </span>
                    </span>
                    <span className={cn("block truncate text-sm", c.unread ? "text-foreground" : "text-muted-foreground")}>
                      {c.last_mine ? t("you", { text: c.last_body }) : c.last_body}
                    </span>
                  </span>
                  {c.unread > 0 && (
                    <span className="min-w-5 rounded-full bg-accent px-1.5 text-center text-xs leading-5 font-semibold text-accent-foreground" aria-label={t("unread", { count: c.unread })}>
                      {c.unread}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
