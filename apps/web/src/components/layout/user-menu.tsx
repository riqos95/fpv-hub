"use client";

import { LogIn, LogOut, Settings, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { SignOutForm } from "@/modules/auth/sign-out-button";

/** Menu konta: wariant "sidebar" (tablet/desktop) albo "compact" (nagłówek mobilny). */
export function UserMenu({ variant }: { variant: "sidebar" | "compact" }) {
  const t = useTranslations("account");
  const session = useSession();

  if (session.status === "loading") {
    return <div className={cn("animate-pulse rounded-md bg-surface-2", variant === "compact" ? "size-9" : "h-10 w-full")} aria-hidden />;
  }

  if (!session.isAuthenticated || !session.user) {
    if (variant === "compact") {
      return (
        <Button asChild variant="ghost" size="icon" aria-label={t("login")}>
          <Link href="/auth/login">
            <LogIn aria-hidden />
          </Link>
        </Button>
      );
    }
    return (
      <div className="flex flex-col gap-2 lg:flex-row" data-testid="anon-menu">
        <Button asChild size="sm" className="lg:flex-1" title={t("login")}>
          <Link href="/auth/login">
            <LogIn aria-hidden />
            <span className="sr-only lg:not-sr-only">{t("login")}</span>
          </Link>
        </Button>
        <Button asChild size="sm" variant="secondary" className="lg:flex-1" title={t("register")}>
          <Link href="/auth/register">
            <UserPlus aria-hidden />
            <span className="sr-only lg:not-sr-only">{t("register")}</span>
          </Link>
        </Button>
      </div>
    );
  }

  const { user } = session;
  if (variant === "compact") {
    return (
      <Link href="/profile" aria-label={t("myProfile")} className="rounded-full">
        <Avatar src={user.avatarUrl} name={user.name} className="size-9" />
      </Link>
    );
  }

  const item =
    "flex w-full items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-surface-2 hover:text-foreground disabled:opacity-60 lg:justify-start";
  return (
    <div className="space-y-1" data-testid="user-menu">
      <Link href="/profile" className="flex min-w-0 items-center justify-center gap-2 rounded-md p-1 hover:bg-surface-2 lg:justify-start" title={t("myProfile")}>
        <Avatar src={user.avatarUrl} name={user.name} className="size-8" />
        <span className="hidden min-w-0 lg:block">
          <span className="block truncate text-sm font-medium">{user.name}</span>
          <span className="block truncate text-xs text-muted-foreground">@{user.username}</span>
        </span>
      </Link>
      <Link href="/settings/profile" className={item} title={t("settings")}>
        <Settings className="size-4 shrink-0" aria-hidden />
        <span className="sr-only lg:not-sr-only">{t("settings")}</span>
      </Link>
      <SignOutForm>
        {(pending) => (
          <button type="submit" disabled={pending} className={item} title={t("logout")}>
            <LogOut className="size-4 shrink-0" aria-hidden />
            <span className="sr-only lg:not-sr-only">{t("logout")}</span>
          </button>
        )}
      </SignOutForm>
    </div>
  );
}
