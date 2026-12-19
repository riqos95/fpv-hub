"use client";

import { Menu, Settings, UserRound, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { getNavModules, isActivePath } from "@/modules/registry";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { SignOutButton } from "@/modules/auth/sign-out-button";
import { InstallAppLink } from "@/components/pwa/install-button";
import { FeedbackLink } from "./feedback-link";

/** Dolna nawigacja na telefonie: 4 główne moduły + „Więcej” (szuflada z pozostałymi). */
export function BottomNav() {
  const t = useTranslations();
  const pathname = usePathname();
  const session = useSession();
  const items = getNavModules(session);
  const primary = items.filter((m) => m.mobilePrimary);
  const secondary = items.filter((m) => !m.mobilePrimary);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const moreActive = secondary.some((m) => isActivePath(pathname, m.href));

  return (
    <>
      <nav
        aria-label={t("nav.mainLabel")}
        className="print:hidden fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <ul className="grid h-(--bottom-nav-height) grid-cols-5">
          {primary.map((m) => {
            const active = isActivePath(pathname, m.href);
            const Icon = m.icon;
            return (
              <li key={m.id}>
                <Link
                  href={m.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium",
                    active ? "text-accent" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                  <span className="max-w-full truncate px-1">{t(`modules.${m.id}.title`)}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={open}
              className={cn(
                "flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-medium",
                moreActive ? "text-accent" : "text-muted-foreground",
              )}
            >
              <Menu className="size-5" aria-hidden />
              <span>{t("nav.more")}</span>
            </button>
          </li>
        </ul>
      </nav>

      <dialog
        ref={dialogRef}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === dialogRef.current && setOpen(false)}
        aria-labelledby="more-title"
        className="m-0 mt-auto w-full max-w-none rounded-t-xl border border-border bg-surface p-0 text-foreground backdrop:bg-black/60 md:hidden"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 id="more-title" className="font-semibold">
            {t("nav.moreTitle")}
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-md p-2 text-muted-foreground hover:bg-surface-2"
            aria-label={t("nav.close")}
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <ul className="grid grid-cols-2 gap-2 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {secondary.map((m) => {
            const Icon = m.icon;
            const active = isActivePath(pathname, m.href);
            return (
              <li key={m.id}>
                <Link
                  href={m.href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-md border border-border p-3 text-sm font-medium",
                    active ? "bg-accent-soft text-accent" : "bg-surface-2/50",
                  )}
                >
                  <Icon className="size-5 shrink-0" aria-hidden />
                  {t(`modules.${m.id}.title`)}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="grid gap-2 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <InstallAppLink onClick={() => setOpen(false)} className="w-full justify-center border border-border p-3 text-foreground" />
          <FeedbackLink onClick={() => setOpen(false)} className="w-full justify-center border border-accent/40 bg-accent-soft p-3 text-accent" />
        </div>
        {session.isAuthenticated && (
          <div className="space-y-1 border-t border-border px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <Link
              href="/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            >
              <UserRound className="size-4" aria-hidden />
              {t("account.myProfile")}
            </Link>
            <Link
              href="/settings/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-surface-2 hover:text-foreground"
            >
              <Settings className="size-4" aria-hidden />
              {t("account.settings")}
            </Link>
            <SignOutButton onDone={() => setOpen(false)} />
          </div>
        )}
      </dialog>
    </>
  );
}
