"use client";

import { Bell, Shield, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { SignOutButton } from "@/modules/auth/sign-out-button";

const ITEMS = [
  { href: "/settings/profile", key: "profile", icon: UserRound },
  { href: "/settings/notifications", key: "notifications", icon: Bell },
  { href: "/settings/security", key: "security", icon: Shield },
] as const;

export function SettingsNav() {
  const t = useTranslations("settings");
  const pathname = usePathname();
  return (
    <div className="flex flex-wrap gap-2 lg:flex-col">
      <nav aria-label={t("title")} className="contents">
        {ITEMS.map(({ href, key, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium",
                active ? "bg-accent-soft text-accent" : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {t(key)}
            </Link>
          );
        })}
      </nav>
      <SignOutButton className="w-auto lg:w-full" />
    </div>
  );
}
