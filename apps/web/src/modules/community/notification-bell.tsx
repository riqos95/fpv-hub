"use client";

import { countUnreadNotifications } from "@fpv/db";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { useSession } from "@/lib/session";
import { loadBrowserClient } from "@/lib/supabase/lazy";
import { cn } from "@/lib/utils";

/** Dzwonek z liczbą nieprzeczytanych powiadomień (odświeżany przy każdej nawigacji). */
export function NotificationBell({ className, withLabel = false }: { className?: string; withLabel?: boolean }) {
  const t = useTranslations("community");
  const session = useSession();
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  const userId = session.user?.id ?? null;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    loadBrowserClient()
      .then((supabase) => (supabase ? countUnreadNotifications(supabase, userId) : 0))
      .then((n) => !cancelled && setUnread(n))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId, pathname]);

  if (!session.isAuthenticated) return null;
  const shown = userId ? unread : 0;
  const label = `${t("notifications")}${shown ? ` (${shown})` : ""}`;
  return (
    <Link
      href="/community/notifications"
      aria-label={label}
      title={label}
      data-testid="notification-bell"
      className={cn("relative flex items-center gap-2 rounded-md text-muted-foreground hover:bg-surface-2 hover:text-foreground", className)}
    >
      <Bell className="size-5 shrink-0" aria-hidden />
      {withLabel && <span className="sr-only lg:not-sr-only">{t("notifications")}</span>}
      {shown > 0 && (
        <span className="absolute top-0.5 left-5 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] leading-4 font-semibold text-accent-foreground" data-testid="notification-count">
          {shown > 99 ? "99+" : shown}
        </span>
      )}
    </Link>
  );
}
