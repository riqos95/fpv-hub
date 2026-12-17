"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { type TechlabBuildOption, searchBuildsAction } from "./actions";

/** Wyszukiwarka buildu do wczytania w kalkulatorze. */
export function BuildPicker({ onPick, testId }: { onPick: (b: TechlabBuildOption) => void; testId: string }) {
  const t = useTranslations("techlab");
  const tb = useTranslations("builds");
  const id = useId();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<TechlabBuildOption[] | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const r = await searchBuildsAction(q).catch(() => []);
      if (!cancelled) setResults(r);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q]);

  const shown = q.trim().length >= 2 ? results : null;

  return (
    <div className="relative space-y-1.5" data-testid={testId}>
      <label htmlFor={id} className="text-sm font-medium">
        {t("fromBuild")}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input id={id} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("fromBuildSearch")} className="pl-9" autoComplete="off" />
      </div>
      <p className="text-xs text-muted-foreground">{t("fromBuildHint")}</p>
      {shown && (
        <ul className="absolute inset-x-0 top-[4.5rem] z-20 rounded-md border border-border bg-surface shadow-lg">
          {shown.length === 0 ? (
            <li className="p-3 text-xs text-muted-foreground">{t("fromBuildNoResults")}</li>
          ) : (
            shown.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-surface-2"
                  onClick={() => {
                    onPick(b);
                    setQ("");
                    setResults(null);
                  }}
                  data-testid="build-option"
                >
                  <span className="truncate">{b.name}</span>
                  {b.isDemo && <span className="text-xs text-warning">{tb("demo")}</span>}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
