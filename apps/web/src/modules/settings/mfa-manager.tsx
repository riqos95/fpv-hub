"use client";

import { totpCodeSchema } from "@fpv/core";
import { verifyTotp } from "@fpv/db";
import type { Factor } from "@supabase/supabase-js";
import { KeyRound, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { getBrowserClient } from "@/lib/supabase/client";

type Enrollment = { factorId: string; qr: string; secret: string };

/**
 * Zarządzanie TOTP (Supabase Auth MFA). Kody zapasowe nie są obsługiwane przez Supabase,
 * dlatego zalecamy dodanie drugiego urządzenia (drugi czynnik) — patrz docs/security.md.
 */
export function MfaManager() {
  const t = useTranslations("security.mfa");
  const router = useRouter();
  const [factors, setFactors] = useState<Factor[]>([]);
  const [aal, setAal] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const supabase = getBrowserClient();
    if (!supabase) return;
    const [{ data: list }, { data: level }] = await Promise.all([
      supabase.auth.mfa.listFactors(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);
    setFactors(list?.totp.filter((f) => f.status === "verified") ?? []);
    setAal(level?.currentLevel ?? null);
  }, []);

  useEffect(() => {
    // Synchronizacja z zewnętrznym systemem (Supabase Auth) po zamontowaniu.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  async function startEnroll() {
    const supabase = getBrowserClient();
    if (!supabase) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    // Usuń porzucone, niezweryfikowane czynniki (inaczej limit / konflikt nazw).
    const { data: list } = await supabase.auth.mfa.listFactors();
    for (const f of list?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });

    const { data, error: err } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `FPV HUB ${new Date().toISOString().slice(0, 16).replace("T", " ")}`,
    });
    setBusy(false);
    if (err || !data) return setError(t("errors.enroll"));
    setEnrollment({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function verify() {
    const supabase = getBrowserClient();
    if (!supabase || !enrollment) return;
    const parsed = totpCodeSchema.safeParse(code);
    if (!parsed.success) return setError(t("errors.code"));
    setBusy(true);
    setError(null);
    const { error: err } = await verifyTotp(supabase, enrollment.factorId, parsed.data);
    setBusy(false);
    if (err?.code === "mfa_ip_address_mismatch") return setError(t("errors.network"));
    if (err) return setError(t("errors.verify"));
    setEnrollment(null);
    setCode("");
    setNotice(t("enabled"));
    await refresh();
    router.refresh();
  }

  async function remove(factorId: string) {
    const supabase = getBrowserClient();
    if (!supabase) return;
    if (!window.confirm(t("confirmRemove"))) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.mfa.unenroll({ factorId });
    setBusy(false);
    if (err) return setError(t("errors.remove"));
    await supabase.auth.refreshSession();
    setNotice(t("removed"));
    await refresh();
    router.refresh();
  }

  return (
    <div className="space-y-4" data-testid="mfa-manager">
      {notice && <Alert variant="success">{notice}</Alert>}
      {error && <Alert variant="danger">{error}</Alert>}

      {factors.length > 0 ? (
        <ul className="space-y-2">
          {factors.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-background/40 p-3">
              <ShieldCheck className="size-5 text-success" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{f.friendly_name ?? t("authenticator")}</p>
                <p className="text-xs text-muted-foreground">{t("addedOn", { date: new Date(f.created_at) })}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy || aal !== "aal2"}
                title={aal !== "aal2" ? t("removeNeedsAal2") : undefined}
                onClick={() => remove(f.id)}
              >
                <Trash2 aria-hidden />
                {t("remove")}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      )}

      {enrollment ? (
        <div className="grid gap-4 rounded-md border border-accent/40 bg-accent-soft/40 p-4 md:grid-cols-[auto_1fr]">
          {/* QR z Supabase jako data:image/svg+xml */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={enrollment.qr} alt={t("qrAlt")} className="size-44 rounded-md bg-white p-2" />
          <div className="space-y-3">
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li>{t("step1")}</li>
              <li>{t("step2")}</li>
            </ol>
            <p className="text-xs text-muted-foreground">
              {t("manualSecret")}{" "}
              <code className="break-all rounded bg-background px-1.5 py-0.5 font-mono text-foreground" data-testid="totp-secret">
                {enrollment.secret}
              </code>
            </p>
            <Field id="totp" label={t("codeLabel")}>
              <Input
                {...fieldAria("totp")}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className="max-w-40 text-center font-mono tracking-[0.4em]"
              />
            </Field>
            <div className="flex gap-2">
              <Button type="button" disabled={busy} onClick={verify}>
                {busy && <Loader2 className="animate-spin" aria-hidden />}
                {t("verify")}
              </Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setEnrollment(null)}>
                {t("cancel")}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <Button type="button" variant={factors.length ? "secondary" : "default"} disabled={busy} onClick={startEnroll}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
          {factors.length ? t("addAnother") : t("enable")}
        </Button>
      )}
      {factors.length === 1 && <Badge variant="muted">{t("backupTip")}</Badge>}
    </div>
  );
}
