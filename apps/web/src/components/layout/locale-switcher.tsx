"use client";

import { ALL_LOCALES } from "@fpv/i18n";
import { Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/** Przełącznik języka. Języki wyłączone flagą są widoczne, ale nieaktywne. */
export function LocaleSwitcher({ className }: { className?: string }) {
  const t = useTranslations("locale");
  const current = useLocale();
  const pathname = usePathname();
  const enabled = routing.locales as readonly string[];

  return (
    <div role="group" aria-label={t("label")} className={cn("flex items-center gap-1 text-xs", className)}>
      <Languages className="size-4 text-muted-foreground" aria-hidden />
      {ALL_LOCALES.map((l) => {
        const isEnabled = enabled.includes(l);
        const base = "rounded-md px-2 py-1 font-medium uppercase";
        if (l === current)
          return (
            <span key={l} aria-current="true" title={t(l)} className={cn(base, "bg-accent-soft text-accent")}>
              {l}
            </span>
          );
        if (!isEnabled)
          return (
            <span
              key={l}
              aria-disabled="true"
              title={`${t(l)} (${t("comingSoon")})`}
              className={cn(base, "cursor-not-allowed text-muted-foreground/50")}
            >
              {l}
            </span>
          );
        return (
          <Link key={l} href={pathname} locale={l} title={t(l)} className={cn(base, "text-muted-foreground hover:text-foreground")}>
            {l}
          </Link>
        );
      })}
    </div>
  );
}
