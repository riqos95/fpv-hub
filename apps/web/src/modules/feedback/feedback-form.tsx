"use client";

import { FEEDBACK_KINDS, FEEDBACK_LIMITS, type FeedbackKind } from "@fpv/core";
import { Bug, Lightbulb, Loader2, MessageSquare, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useMessage } from "@/modules/auth/form-parts";
import { submitFeedbackAction } from "./actions";

const ICONS = { idea: Lightbulb, bug: Bug, other: MessageSquare } as const;

/** Formularz uwagi. `from` to ścieżka strony, z której przyszła osoba (pomaga znaleźć problem). */
export function FeedbackForm({ from }: { from: string | null }) {
  const t = useTranslations("feedback");
  const msg = useMessage();
  const id = useId();
  const [kind, setKind] = useState<FeedbackKind>("idea");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const res = await submitFeedbackAction({ kind, body, pagePath: from });
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSent(true);
    setBody("");
  }

  if (sent) {
    return (
      <div className="space-y-4" data-testid="feedback-sent">
        <Alert variant="success">
          <p className="font-semibold">{t("sentTitle")}</p>
          <p>{t("sentBody")}</p>
        </Alert>
        <div className="flex flex-wrap gap-2">
          {from && (
            <Button asChild>
              <Link href={from.replace(/^\/(pl|en)(?=\/|$)/, "") || "/"}>{t("back")}</Link>
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={() => setSent(false)} data-testid="feedback-another">
            {t("another")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5" data-testid="feedback-form">
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">{t("kindLabel")}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {FEEDBACK_KINDS.map((k) => {
            const Icon = ICONS[k];
            return (
              <label
                key={k}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                  kind === k ? "border-accent bg-accent-soft text-accent" : "border-border bg-surface/70 hover:bg-surface-2",
                )}
              >
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" data-testid={`feedback-kind-${k}`} />
                <Icon className="size-4" aria-hidden />
                {t(`kinds.${k}`)}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-body`} className="text-sm font-medium">
          {t("bodyLabel")}
        </label>
        <Textarea
          id={`${id}-body`}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={FEEDBACK_LIMITS.bodyMax}
          rows={6}
          placeholder={t(`placeholders.${kind}`)}
          aria-invalid={error?.startsWith("validation.") || undefined}
          data-testid="feedback-body"
          required
        />
        <p className="text-xs text-muted-foreground">
          {t("counter", { count: body.trim().length, max: FEEDBACK_LIMITS.bodyMax })}
        </p>
      </div>
      {error && <Alert variant="danger">{msg(error)}</Alert>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{t("privacy")}</p>
        <Button type="submit" disabled={pending} data-testid="feedback-submit">
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
          {t("submit")}
        </Button>
      </div>
    </form>
  );
}
