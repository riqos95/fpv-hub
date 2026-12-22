"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { getNavModules, isActivePath } from "@/modules/registry";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { LocaleSwitcher } from "./locale-switcher";
import { NotificationBell } from "@/modules/community/notification-bell";
import { MessageLink } from "@/modules/messages/message-link";
import { UserMenu } from "./user-menu";
import { InstallAppLink } from "@/components/pwa/install-button";
import { FeedbackLink } from "./feedback-link";
import { Logo } from "./logo";

/** Boczny pasek: szyna z ikonami na tablecie (md), pełny pasek na komputerze (lg+). */
export function Sidebar() {
  const t = useTranslations();
  const pathname = usePathname();
  const items = getNavModules(useSession());

  return (
    <aside className="print:hidden fixed inset-y-0 left-0 z-30 hidden w-20 flex-col border-r border-border bg-surface/70 backdrop-blur-md md:flex lg:w-(--sidebar-width)">
      <div className="flex h-16 items-center justify-center px-4 lg:justify-start lg:px-5">
        <Logo compact className="lg:hidden" />
        <Logo className="hidden lg:flex" />
      </div>
      <nav aria-label={t("nav.mainLabel")} className="flex-1 overflow-y-auto px-3 py-2">
        <ul className="space-y-1">
          {items.map((m) => {
            const active = isActivePath(pathname, m.href);
            const Icon = m.icon;
            return (
              <li key={m.id}>
                <Link
                  href={m.href}
                  aria-current={active ? "page" : undefined}
                  title={t(`modules.${m.id}.title`)}
                  className={cn(
                    "group flex items-center justify-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors lg:justify-start",
                    active
                      ? "bg-accent-soft text-accent"
                      : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
                  )}
                >
                  <Icon className="size-5 shrink-0" aria-hidden />
                  <span className="sr-only lg:not-sr-only">{t(`modules.${m.id}.title`)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="space-y-3 border-t border-border p-3">
        <InstallAppLink compactLabel className="justify-center px-3 py-2 lg:justify-start" />
        <FeedbackLink compactLabel className="justify-center px-3 py-2 lg:justify-start" />
        <MessageLink withLabel className="justify-center px-3 py-2 text-sm font-medium lg:justify-start" />
        <NotificationBell withLabel className="justify-center px-3 py-2 text-sm font-medium lg:justify-start" />
        <UserMenu variant="sidebar" />
        <LocaleSwitcher className="justify-center lg:justify-start" />
      </div>
    </aside>
  );
}
