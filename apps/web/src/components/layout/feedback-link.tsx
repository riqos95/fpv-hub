"use client";

import { MessageSquarePlus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** Odnośnik „Zgłoś uwagę” z bieżącą stroną w parametrze (łatwiej znaleźć, czego dotyczy uwaga). */
export function FeedbackLink({ className, onClick, compactLabel = false }: { className?: string; onClick?: () => void; compactLabel?: boolean }) {
  const t = useTranslations("feedback");
  const locale = useLocale();
  const pathname = usePathname();
  const onFeedback = pathname === "/feedback";
  const from = `/${locale}${pathname === "/" ? "" : pathname}`;
  return (
    <Link
      href={onFeedback ? "/feedback" : { pathname: "/feedback", query: { from } }}
      onClick={onClick}
      title={t("cta")}
      aria-current={onFeedback ? "page" : undefined}
      className={cn("flex items-center gap-3 rounded-md text-sm font-medium", onFeedback ? "text-accent" : "text-muted-foreground hover:bg-surface-2 hover:text-foreground", className)}
      data-testid="feedback-link"
    >
      <MessageSquarePlus className="size-5 shrink-0" aria-hidden />
      <span className={cn(compactLabel && "sr-only lg:not-sr-only")}>{t("cta")}</span>
    </Link>
  );
}
