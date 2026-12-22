"use client";

import { REPORT_REASONS, type ReportTarget } from "@fpv/core";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { useMessage } from "@/modules/auth/form-parts";
import { reportAction, reportMessageAction } from "./actions";

/** Okno zgłoszenia treści (post, komentarz, profil, wiadomość prywatna…). */
export function ReportDialog({
  open,
  onClose,
  targetType,
  targetId,
}: {
  open: boolean;
  onClose: () => void;
  targetType: ReportTarget | "message";
  targetId: string;
}) {
  const t = useTranslations("community.report");
  const msg = useMessage();
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<string>("");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const res = await (targetType === "message" ? reportMessageAction({ messageId: Number(targetId), reason, details }) : reportAction({ targetType, targetId, reason, details }));
    setPending(false);
    if (res.ok) {
      setSent(true);
      return;
    }
    const field = res.fieldErrors ? Object.values(res.fieldErrors)[0] : null;
    setError(field ? `validation.${field}` : (res.error ?? "community.errors.generic"));
  }

  function close() {
    setSent(false);
    setReason("");
    setDetails("");
    setError(null);
    onClose();
  }

  return (
    <dialog
      ref={ref}
      onClose={close}
      aria-labelledby={`${id}-title`}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-lg border border-border bg-surface p-0 text-foreground backdrop:bg-black/60"
      data-testid="report-dialog"
    >
      <form onSubmit={submit} className="space-y-4 p-5">
        <div>
          <h2 id={`${id}-title`} className="text-lg font-semibold">
            {t("title")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("description")}</p>
        </div>
        {sent ? (
          <Alert variant="success">{t("sent")}</Alert>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-medium">{t("reason")}</legend>
              {REPORT_REASONS.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm">
                  <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
                  {t(`reasons.${r}`)}
                </label>
              ))}
            </fieldset>
            <div className="space-y-1.5">
              <label htmlFor={`${id}-details`} className="text-sm font-medium">
                {t("details")}
              </label>
              <Textarea id={`${id}-details`} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} rows={3} />
            </div>
            {error && <Alert variant="danger">{msg(error)}</Alert>}
          </>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>
            {t("cancel")}
          </Button>
          {!sent && (
            <Button type="submit" disabled={pending || !reason}>
              {t("submit")}
            </Button>
          )}
        </div>
      </form>
    </dialog>
  );
}
