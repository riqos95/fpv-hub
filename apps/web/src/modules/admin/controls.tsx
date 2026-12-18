"use client";

import { BAN_DURATIONS } from "@fpv/core";
import { Ban, Check, Eye, EyeOff, Loader2, RotateCcw, ShieldMinus, ShieldPlus, Trash2, UserX, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { useMessage } from "@/modules/auth/form-parts";
import type { ActionResult } from "@/modules/community/errors";
import {
  banUserAction,
  deleteBuildPartAction,
  deleteContentAction,
  deleteFeedbackAction,
  resetProfileAction,
  resolveReportAction,
  reviewComponentAction,
  setFeedbackStatusAction,
  setHiddenAction,
  setModeratorAction,
  unbanUserAction,
} from "./actions";

/** Wywołanie akcji z obsługą stanu, błędu i odświeżeniem danych strony po sukcesie. */
export function useRunAction() {
  const router = useRouter();
  const msg = useMessage();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function run(fn: () => Promise<ActionResult | { ok: boolean; error?: string }>, onOk?: () => void) {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(msg(("error" in res && res.error) || "community.errors.generic"));
        return;
      }
      onOk?.();
      router.refresh();
    });
  }
  return { pending, error, run, setError };
}

/** Formularz z polem „powód” (ukrycie, usunięcie, czyszczenie profilu, blokada). */
function ReasonForm({
  label,
  confirmLabel,
  danger,
  pending,
  onCancel,
  onSubmit,
  testId,
  children,
}: {
  label: string;
  confirmLabel: string;
  danger?: boolean;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (reason: string) => void;
  testId: string;
  children?: React.ReactNode;
}) {
  const t = useTranslations("admin.actions");
  const id = useId();
  const [reason, setReason] = useState("");
  return (
    <form
      className="mt-2 flex w-full flex-col gap-2 rounded-md border border-border bg-surface-2/50 p-3 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(reason);
      }}
      data-testid={testId}
    >
      <div className="flex-1 space-y-1">
        <label htmlFor={id} className="block text-xs font-medium">
          {label}
        </label>
        <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required minLength={3} autoFocus />
      </div>
      {children}
      <div className="flex gap-2">
        <Button type="submit" size="sm" className={danger ? "h-10 bg-danger text-white hover:bg-danger/85" : "h-10"} disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          {confirmLabel}
        </Button>
        <Button type="button" variant="ghost" size="sm" className="h-10" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

/** Ukrycie, przywrócenie i usunięcie treści (post, komentarz, build, opinia, miejscówka). */
export function ModerationControls({ type, id, hidden }: { type: string; id: string; hidden: boolean }) {
  const t = useTranslations("admin.actions");
  const { pending, error, run } = useRunAction();
  const [mode, setMode] = useState<"hide" | "delete" | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {hidden ? (
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => setHiddenAction(type, id, false, ""))} data-testid="mod-unhide">
          <Eye aria-hidden />
          {t("unhide")}
        </Button>
      ) : (
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => setMode("hide")} data-testid="mod-hide">
          <EyeOff aria-hidden />
          {t("hide")}
        </Button>
      )}
      <Button size="sm" variant="ghost" className="text-danger hover:text-danger" disabled={pending} onClick={() => setMode("delete")} data-testid="mod-delete">
        <Trash2 aria-hidden />
        {t("delete")}
      </Button>
      {mode === "hide" && (
        <ReasonForm
          label={t("hideReason")}
          confirmLabel={t("hideConfirm")}
          pending={pending}
          onCancel={() => setMode(null)}
          onSubmit={(r) => run(() => setHiddenAction(type, id, true, r), () => setMode(null))}
          testId="mod-hide-form"
        />
      )}
      {mode === "delete" && (
        <ReasonForm
          label={t("deleteReason")}
          confirmLabel={t("deleteConfirm")}
          danger
          pending={pending}
          onCancel={() => setMode(null)}
          onSubmit={(r) => run(() => deleteContentAction(type, id, r), () => setMode(null))}
          testId="mod-delete-form"
        />
      )}
      {error && <Alert variant="danger" className="w-full">{error}</Alert>}
    </div>
  );
}

/** Zatwierdzenie albo odrzucenie (z powodem) części zgłoszonej przez użytkownika. */
export function SubmissionControls({ componentId }: { componentId: string }) {
  const t = useTranslations("admin.submissions");
  const { pending, error, run } = useRunAction();
  const [rejecting, setRejecting] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={pending} onClick={() => run(() => reviewComponentAction(componentId, true))} data-testid="submission-approve">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
        {t("approve")}
      </Button>
      <Button size="sm" variant="ghost" className="text-danger hover:text-danger" disabled={pending} onClick={() => setRejecting(true)} data-testid="submission-reject">
        <X aria-hidden />
        {t("reject")}
      </Button>
      {rejecting && (
        <ReasonForm
          label={t("rejectReason")}
          confirmLabel={t("rejectConfirm")}
          danger
          pending={pending}
          onCancel={() => setRejecting(false)}
          onSubmit={(r) => run(() => reviewComponentAction(componentId, false, r), () => setRejecting(false))}
          testId="submission-reject-form"
        />
      )}
      {error && <Alert variant="danger" className="w-full">{error}</Alert>}
    </div>
  );
}

/** Zamknięcie zgłoszenia (rozpatrzone / odrzucone) albo ponowne otwarcie. */
export function ReportStatusControls({ reportId, status }: { reportId: string; status: string }) {
  const t = useTranslations("admin.reports");
  const id = useId();
  const { pending, error, run } = useRunAction();
  const [note, setNote] = useState("");
  if (status !== "open") {
    return (
      <div className="space-y-2">
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => resolveReportAction(reportId, "open", ""))} data-testid="report-reopen">
          <RotateCcw aria-hidden />
          {t("reopen")}
        </Button>
        {error && <Alert variant="danger">{error}</Alert>}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1">
          <label htmlFor={id} className="text-xs font-medium">
            {t("note")}
          </label>
          <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={t("notePlaceholder")} />
        </div>
        <div className="flex gap-2">
          <Button size="sm" className="h-10" disabled={pending} onClick={() => run(() => resolveReportAction(reportId, "resolved", note))} data-testid="report-resolve">
            <Check aria-hidden />
            {t("resolve")}
          </Button>
          <Button size="sm" variant="secondary" className="h-10" disabled={pending} onClick={() => run(() => resolveReportAction(reportId, "dismissed", note))} data-testid="report-dismiss">
            <X aria-hidden />
            {t("dismiss")}
          </Button>
        </div>
      </div>
      {error && <Alert variant="danger">{error}</Alert>}
    </div>
  );
}

/**
 * Działania na koncie: blokada, odblokowanie, wyczyszczenie profilu, rola moderatora (owner).
 * Przyciski chowamy, gdy baza i tak odmówi (owner, własne konto, moderator wobec staff).
 */
export function UserControls({
  userId,
  username,
  banned,
  role,
  viewerRole,
  isSelf,
}: {
  userId: string;
  username: string;
  banned: boolean;
  role: "owner" | "moderator" | null;
  viewerRole: "owner" | "moderator";
  isSelf: boolean;
}) {
  const t = useTranslations("admin.users");
  const ta = useTranslations("admin.actions");
  const durationId = useId();
  const { pending, error, run } = useRunAction();
  const [mode, setMode] = useState<"ban" | "reset" | null>(null);
  const [duration, setDuration] = useState<string>("7");

  const protectedAccount = isSelf || role === "owner" || (viewerRole === "moderator" && role !== null);
  if (protectedAccount) {
    return <p className="text-xs text-muted-foreground">{isSelf ? t("self") : t("protected")}</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid={`user-controls-${username}`}>
      {banned ? (
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => unbanUserAction(userId))} data-testid="user-unban">
          <RotateCcw aria-hidden />
          {t("unban")}
        </Button>
      ) : (
        <Button size="sm" variant="secondary" disabled={pending} onClick={() => setMode("ban")} data-testid="user-ban">
          <Ban aria-hidden />
          {t("ban")}
        </Button>
      )}
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => setMode("reset")} data-testid="user-reset">
        <UserX aria-hidden />
        {t("reset")}
      </Button>
      {viewerRole === "owner" &&
        (role === "moderator" ? (
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setModeratorAction(userId, false))} data-testid="user-demote">
            <ShieldMinus aria-hidden />
            {t("demote")}
          </Button>
        ) : (
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setModeratorAction(userId, true))} data-testid="user-promote">
            <ShieldPlus aria-hidden />
            {t("promote")}
          </Button>
        ))}
      {mode === "ban" && (
        <ReasonForm
          label={t("banReason")}
          confirmLabel={t("banConfirm")}
          danger
          pending={pending}
          onCancel={() => setMode(null)}
          onSubmit={(r) => run(() => banUserAction({ userId, reason: r, duration }), () => setMode(null))}
          testId="user-ban-form"
        >
          <div className="space-y-1">
            <label htmlFor={durationId} className="block text-xs font-medium">
              {t("duration")}
            </label>
            <Select id={durationId} value={duration} onChange={(e) => setDuration(e.target.value)} className="sm:w-40">
              {BAN_DURATIONS.map((d) => (
                <option key={d} value={d}>
                  {d === "permanent" ? t("permanent") : t("days", { count: Number(d) })}
                </option>
              ))}
            </Select>
          </div>
        </ReasonForm>
      )}
      {mode === "reset" && (
        <ReasonForm
          label={t("resetReason")}
          confirmLabel={ta("confirm")}
          pending={pending}
          onCancel={() => setMode(null)}
          onSubmit={(r) => run(() => resetProfileAction(userId, r), () => setMode(null))}
          testId="user-reset-form"
        />
      )}
      {error && <Alert variant="danger" className="w-full">{error}</Alert>}
    </div>
  );
}

/** Uwaga użytkownika: oznacz jako załatwioną / przywróć oraz usuń (np. spam) z potwierdzeniem. */
export function FeedbackControls({ feedbackId, status }: { feedbackId: string; status: string }) {
  const t = useTranslations("admin.feedback");
  const { pending, error, run } = useRunAction();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "new" ? (
        <Button size="sm" disabled={pending} onClick={() => run(() => setFeedbackStatusAction(feedbackId, true))} data-testid="feedback-done">
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
          {t("markDone")}
        </Button>
      ) : (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setFeedbackStatusAction(feedbackId, false))} data-testid="feedback-reopen">
          <RotateCcw aria-hidden />
          {t("reopen")}
        </Button>
      )}
      {confirming ? (
        <>
          <Button size="sm" variant="ghost" className="text-danger hover:text-danger" disabled={pending} onClick={() => run(() => deleteFeedbackAction(feedbackId))} data-testid="feedback-delete-confirm">
            <Trash2 aria-hidden />
            {t("deleteConfirm")}
          </Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirming(false)}>
            {t("cancel")}
          </Button>
        </>
      ) : (
        <Button size="sm" variant="ghost" className="text-danger hover:text-danger" disabled={pending} onClick={() => setConfirming(true)} data-testid="feedback-delete">
          <Trash2 aria-hidden />
          {t("delete")}
        </Button>
      )}
      {error && <Alert variant="danger" className="w-full">{error}</Alert>}
    </div>
  );
}

export function BuildPartControls({ componentId }: { componentId: string }) {
  const t = useTranslations("admin.buildParts");
  const { pending, error, run } = useRunAction();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {confirming ? (
        <>
          <Button size="sm" variant="ghost" className="text-danger hover:text-danger" disabled={pending} onClick={() => run(() => deleteBuildPartAction(componentId))} data-testid="build-part-delete-confirm">
            <Trash2 aria-hidden />
            {t("deleteConfirm")}
          </Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirming(false)}>
            {t("cancel")}
          </Button>
        </>
      ) : (
        <Button size="sm" variant="ghost" className="text-danger hover:text-danger" disabled={pending} onClick={() => setConfirming(true)} data-testid="build-part-delete">
          <Trash2 aria-hidden />
          {t("delete")}
        </Button>
      )}
      {error && <Alert variant="danger" className="w-full">{error}</Alert>}
    </div>
  );
}
