import { ChevronLeft, ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export function AdminHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {description && <p className="max-w-3xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

type Query = Record<string, string | number | undefined | null>;

function clean(q: Query): Record<string, string> {
  return Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [k, String(v)]));
}

/** Zakładki-filtry jako linki (stan w adresie). */
export function FilterTabs({
  pathname,
  query,
  param,
  value,
  options,
  label,
}: {
  pathname: string;
  query: Query;
  param: string;
  value: string;
  options: { value: string; label: string }[];
  label: string;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Link
            key={o.value}
            href={{ pathname, query: clean({ ...query, [param]: o.value, page: undefined }) }}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              active ? "border-accent bg-accent-soft text-accent" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </Link>
        );
      })}
    </nav>
  );
}

export async function Pager({ pathname, query, page, hasMore }: { pathname: string; query: Query; page: number; hasMore: boolean }) {
  const t = await getTranslations("admin");
  if (page <= 1 && !hasMore) return null;
  return (
    <div className="flex items-center justify-between gap-2">
      {page > 1 ? (
        <Button asChild variant="secondary" size="sm">
          <Link href={{ pathname, query: clean({ ...query, page: page - 1 }) }}>
            <ChevronLeft aria-hidden />
            {t("prev")}
          </Link>
        </Button>
      ) : (
        <span />
      )}
      <span className="text-xs text-muted-foreground">{t("page", { page })}</span>
      {hasMore ? (
        <Button asChild variant="secondary" size="sm">
          <Link href={{ pathname, query: clean({ ...query, page: page + 1 }) }}>
            {t("next")}
            <ChevronRight aria-hidden />
          </Link>
        </Button>
      ) : (
        <span />
      )}
    </div>
  );
}

/** Formularz wyszukiwania GET (bez JS), zachowuje pozostałe parametry. */
export async function SearchForm({ query, hidden, placeholder }: { query: string; hidden: Record<string, string>; placeholder: string }) {
  const t = await getTranslations("admin");
  return (
    <form method="get" className="flex gap-2" role="search">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label className="sr-only" htmlFor="admin-q">
        {placeholder}
      </label>
      <input
        id="admin-q"
        name="q"
        autoComplete="off"
        defaultValue={query}
        maxLength={60}
        placeholder={placeholder}
        className="h-9 w-full max-w-sm rounded-md border border-border bg-background/60 px-3 text-sm focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <Button type="submit" size="sm" variant="secondary" className="h-9">
        {t("search")}
      </Button>
    </form>
  );
}

export function formatDateTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Warsaw" }).format(new Date(iso));
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function truncate(s: string, n = 180): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
}
