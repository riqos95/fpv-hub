import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

type Href = ComponentProps<typeof Link>["href"];

/** Gwiazdki (tylko podgląd); `value` 0–5, może być ułamkowe. */
export function Stars({ value, className }: { value: number | null; className?: string }) {
  const v = value ?? 0;
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-hidden>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn("size-3.5", v >= n - 0.25 ? "fill-warning text-warning" : "text-muted-foreground/50")} />
      ))}
    </span>
  );
}

/** Odznaka danych przykładowych (zawsze widoczna przy pozycjach demo). */
export function DemoBadge({ label }: { label: string }) {
  return (
    <Badge variant="warning" data-testid="demo-badge">
      {label}
    </Badge>
  );
}

export function Pill({ href, active, children }: { href: Href; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active ? "border-accent/40 bg-accent-soft text-accent" : "border-border text-muted-foreground hover:bg-surface-2 hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}

/** Paginacja numerowana (strony list z filtrami). */
export function Pagination({ page, pages, hrefFor }: { page: number; pages: number; hrefFor: (p: number) => Href }) {
  const t = useTranslations("builds.pagination");
  if (pages <= 1) return null;
  return (
    <nav className="flex items-center justify-center gap-3 text-sm" aria-label={t("page", { page, pages })}>
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className="rounded-md border border-border px-3 py-1.5 hover:bg-surface-2" rel="prev">
          {t("prev")}
        </Link>
      ) : null}
      <span className="text-muted-foreground">{t("page", { page, pages })}</span>
      {page < pages ? (
        <Link href={hrefFor(page + 1)} className="rounded-md border border-border px-3 py-1.5 hover:bg-surface-2" rel="next">
          {t("next")}
        </Link>
      ) : null}
    </nav>
  );
}

/** Wiersz „etykieta: wartość” w tabeli parametrów. */
export function SpecRow({ label, children, highlight }: { label: ReactNode; children: ReactNode; highlight?: boolean }) {
  return (
    <div className={cn("grid grid-cols-[minmax(0,10rem)_1fr] gap-3 px-3 py-2 text-sm", highlight && "bg-accent-soft/40")}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
