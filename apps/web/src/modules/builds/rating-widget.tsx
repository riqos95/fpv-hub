"use client";

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { useMessage } from "@/modules/auth/form-parts";
import { cn } from "@/lib/utils";
import { rateSpotAction } from "@/modules/spots/actions";
import { rateBuildAction } from "./actions";

/** Ocena buildu lub miejscówki 1–5 (zalogowani, nie autor). Kliknięcie tej samej gwiazdki usuwa ocenę. */
export function RatingWidget({ buildId, initial, kind = "build" }: { buildId: string; initial: number | null; kind?: "build" | "spot" }) {
  const t = useTranslations("builds.rate");
  const msg = useMessage();
  const router = useRouter();
  const [value, setValue] = useState<number | null>(initial);
  const [hover, setHover] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const shown = hover ?? value ?? 0;

  function rate(n: number | null) {
    const prev = value;
    setValue(n);
    setError(null);
    setSaved(false);
    // Podgląd spod kursora nie może zasłonić zapisanego stanu (np. po usunięciu oceny).
    setHover(null);
    start(async () => {
      const res = kind === "spot" ? await rateSpotAction(buildId, n) : await rateBuildAction(buildId, n);
      if (!res.ok) {
        setValue(prev);
        setError(res.error ?? "community.errors.generic");
        return;
      }
      setSaved(n !== null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-1.5" data-testid="rating-widget">
      <p className="text-sm font-medium">{value === null ? t("prompt") : t("title")}</p>
      <div className="-ml-1.5 flex items-center" role="group" aria-label={t(kind === "spot" ? "hintSpot" : "hint")} onPointerLeave={() => setHover(null)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            disabled={pending}
            aria-pressed={value === n}
            aria-label={t("star", { n })}
            // Podgląd tylko dla myszy: na telefonie liczy się samo dotknięcie.
            onPointerEnter={(e) => e.pointerType === "mouse" && setHover(n)}
            onClick={() => rate(value === n ? null : n)}
            className="rounded p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Star className={cn("size-7", shown >= n ? "fill-warning text-warning" : "text-muted-foreground/60")} aria-hidden />
          </button>
        ))}
        {value !== null && (
          <button type="button" onClick={() => rate(null)} disabled={pending} className="ml-2 text-xs text-muted-foreground hover:underline">
            {t("remove")}
          </button>
        )}
      </div>
      {saved && !error && (
        <p role="status" className="text-xs text-muted-foreground">
          {t("saved")}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {msg(error)}
        </p>
      )}
    </div>
  );
}
