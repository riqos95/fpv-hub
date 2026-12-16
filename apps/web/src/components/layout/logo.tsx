import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8", className)}>
      <rect width="32" height="32" rx="9" fill="var(--accent)" />
      <g stroke="var(--accent-foreground)" strokeWidth="2.4" strokeLinecap="round" fill="none">
        <path d="M10 10l12 12M22 10L10 22" />
        <circle cx="9" cy="9" r="3" />
        <circle cx="23" cy="9" r="3" />
        <circle cx="9" cy="23" r="3" />
        <circle cx="23" cy="23" r="3" />
      </g>
    </svg>
  );
}

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  const t = useTranslations("app");
  return (
    <Link href="/" className={cn("flex items-center gap-2.5 font-semibold tracking-tight", className)} aria-label={t("name")}>
      <LogoMark />
      {!compact && <span className="text-lg">{t("name")}</span>}
    </Link>
  );
}
