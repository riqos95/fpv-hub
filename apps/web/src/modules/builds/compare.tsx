"use client";

import { BUILD_LIMITS } from "@fpv/core";
import { GitCompareArrows, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useSyncExternalStore } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/**
 * Wybór pozycji do porównania (buildy albo komponenty). Trzymany w sessionStorage karty:
 * to tymczasowy stan interfejsu, nie dane użytkownika (te są w bazie).
 */
export type CompareKind = "builds" | "components";
const MAX = BUILD_LIMITS.compareMax;
const EVENT = "fpv-compare-change";
const key = (kind: CompareKind) => `fpv.compare.${kind}`;

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function readRaw(kind: CompareKind): string {
  try {
    return sessionStorage.getItem(key(kind)) ?? "[]";
  } catch {
    return "[]";
  }
}

function parse(raw: string): string[] {
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v)
      ? v.filter((x): x is string => typeof x === "string").slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

function write(kind: CompareKind, ids: string[]) {
  try {
    sessionStorage.setItem(key(kind), JSON.stringify(ids.slice(0, MAX)));
  } catch {
    // Prywatny tryb bez sessionStorage: porównywarka działa wtedy tylko przez adres.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useCompare(kind: CompareKind) {
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(kind),
    () => "[]",
  );
  const ids = useMemo(() => parse(raw), [raw]);
  return {
    ids,
    has: (id: string) => ids.includes(id),
    full: ids.length >= MAX,
    toggle: (id: string) =>
      write(
        kind,
        ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
      ),
    clear: () => write(kind, []),
  };
}

export function CompareToggle({
  kind,
  id,
  className,
}: {
  kind: CompareKind;
  id: string;
  className?: string;
}) {
  const t = useTranslations("builds");
  const c = useCompare(kind);
  const active = c.has(id);
  const disabled = !active && c.full;
  return (
    <button
      type="button"
      onClick={() => c.toggle(id)}
      disabled={disabled}
      aria-pressed={active}
      title={disabled ? t("compare.full", { max: MAX }) : undefined}
      data-testid="compare-toggle"
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors disabled:opacity-50",
        active
          ? "border-accent/40 bg-accent-soft text-accent"
          : "border-border text-muted-foreground hover:bg-surface-2 hover:text-foreground",
        className,
      )}
    >
      <GitCompareArrows className="size-3.5" aria-hidden />
      {active ? t("actions.compareRemove") : t("actions.compare")}
    </button>
  );
}

/** Pasek u dołu ekranu z liczbą wybranych pozycji i przejściem do porównania. */
export function CompareTray({ kind }: { kind: CompareKind }) {
  const t = useTranslations("builds.compare");
  const c = useCompare(kind);
  if (c.ids.length === 0) return null;
  const path = kind === "builds" ? "/builds/compare" : "/components/compare";
  return (
    <>
      {/* Odstęp na końcu strony, żeby pasek nie zasłaniał ostatnich elementów. */}
      <div aria-hidden className="h-20" />
      <div
        className="fixed inset-x-3 bottom-20 z-30 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-xl border border-border bg-surface/95 p-3 shadow-lg backdrop-blur md:bottom-6"
        data-testid="compare-tray"
        role="region"
        aria-label={t("open")}
      >
        <span className="text-sm">
          {t("tray", { count: c.ids.length, max: MAX })}
        </span>
        <span className="flex items-center gap-2">
          <button
            type="button"
            onClick={c.clear}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-surface-2"
          >
            <X className="size-3.5" aria-hidden />
            {t("clear")}
          </button>
          {c.ids.length >= 2 ? (
            <Link
              href={{ pathname: path, query: { ids: c.ids.join(",") } }}
              className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-foreground hover:bg-accent-strong"
            >
              {t("open")}
            </Link>
          ) : null}
        </span>
      </div>
    </>
  );
}
