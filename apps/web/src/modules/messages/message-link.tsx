"use client";

import { countUnreadMessages } from "@fpv/db";
import { MessageSquare } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { useSession } from "@/lib/session";
import { loadBrowserClient } from "@/lib/supabase/lazy";
import { cn } from "@/lib/utils";

/** Ikona wiadomości z liczbą nieprzeczytanych (odświeżana przy nawigacji i po powrocie do aplikacji). */
export function MessageLink({ className, withLabel = false }: { className?: string; withLabel?: boolean }) {
  const t = useTranslations("messages");
  const session = useSession();
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  const userId = session.user?.id ?? null;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const load = () => {
      if (document.hidden) return;
      loadBrowserClient()
        .then((supabase) => (supabase ? countUnreadMessages(supabase) : 0))
        .then((n) => !cancelled && setUnread(n))
        .catch(() => undefined);
    };
    load();
    document.addEventListener("visibilitychange", load);
    window.addEventListener("fpv:messages-read", load);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("fpv:messages-read", load);
    };
  }, [userId, pathname]);

  if (!session.isAuthenticated) return null;
  const shown = userId ? unread : 0;
  const label = `${t("title")}${shown ? ` (${shown})` : ""}`;
  return (
    <Link
      href="/messages"
      aria-label={label}
      title={label}
      data-testid="message-link"
      className={cn("relative flex items-center gap-2 rounded-md text-muted-foreground hover:bg-surface-2 hover:text-foreground", className)}
    >
      <MessageSquare className="size-5 shrink-0" aria-hidden />
      {withLabel && <span className="sr-only lg:not-sr-only">{t("title")}</span>}
      {shown > 0 && (
        <span className="absolute top-0.5 left-5 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] leading-4 font-semibold text-accent-foreground" data-testid="message-count">
          {shown > 99 ? "99+" : shown}
        </span>
      )}
    </Link>
  );
}
