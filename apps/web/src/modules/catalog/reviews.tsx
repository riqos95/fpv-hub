"use client";

import { COMPONENT_LIMITS } from "@fpv/core";
import { Flag, Loader2, Star, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useMessage } from "@/modules/auth/form-parts";
import { deleteReviewAction, saveReviewAction } from "@/modules/builds/actions";
import { ReportDialog } from "@/modules/community/report-dialog";

/** Formularz własnej opinii o komponencie (dodanie, zmiana, usunięcie). */
export function ReviewForm({ componentId, initial }: { componentId: string; initial: { rating: number; body: string | null } | null }) {
  const t = useTranslations("catalog.review");
  const tRate = useTranslations("builds.rate");
  const msg = useMessage();
  const router = useRouter();
  const [rating, setRating] = useState<number | null>(initial?.rating ?? null);
  const [body, setBody] = useState(initial?.body ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (!rating) return setError("validation.review.rating");
    start(async () => {
      const res = await saveReviewAction({ componentId, rating, body });
      if (!res.ok) {
        const field = res.fieldErrors ? Object.values(res.fieldErrors)[0] : null;
        return setError(field ? `validation.${field}` : (res.error ?? "community.errors.generic"));
      }
      setSaved(true);
      router.refresh();
    });
  }

  function remove() {
    if (!window.confirm(t("deleteConfirm"))) return;
    setError(null);
    start(async () => {
      const res = await deleteReviewAction(componentId);
      if (!res.ok) return setError(res.error ?? "community.errors.generic");
      setRating(null);
      setBody("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={save} className="space-y-3 rounded-lg border border-border p-4" data-testid="review-form" noValidate>
      <p className="text-sm font-medium">{t("yours")}</p>
      <div className="flex items-center gap-1" role="group" aria-label={t("rating")}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={rating === n}
            aria-label={tRate("star", { n })}
            onClick={() => setRating(n)}
            className="rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Star className={cn("size-6", (rating ?? 0) >= n ? "fill-warning text-warning" : "text-muted-foreground/60")} aria-hidden />
          </button>
        ))}
      </div>
      <label className="block space-y-1.5 text-sm">
        <span className="text-muted-foreground">{t("body")}</span>
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={COMPONENT_LIMITS.reviewBodyMax} rows={3} />
      </label>
      {error && <Alert variant="danger">{msg(error)}</Alert>}
      {saved && !error && <Alert variant="success">{t("saved")}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={pending} data-testid="review-submit">
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {initial ? t("update") : t("submit")}
        </Button>
        {initial && (
          <Button type="button" size="sm" variant="ghost" onClick={remove} disabled={pending}>
            <Trash2 aria-hidden />
            {t("delete")}
          </Button>
        )}
      </div>
    </form>
  );
}

export function ReportReviewButton({ reviewId }: { reviewId: string }) {
  const t = useTranslations("catalog.review");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(true)} className="h-7 px-2">
        <Flag aria-hidden />
        <span className="sr-only sm:not-sr-only">{t("report")}</span>
      </Button>
      <ReportDialog open={open} onClose={() => setOpen(false)} targetType="review" targetId={reviewId} />
    </>
  );
}
