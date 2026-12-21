"use client";

import { Bell, BellOff, Loader2, Send } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { disablePush, enablePush, getPushState, type PushState } from "@/components/pwa/push";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { loadBrowserClient } from "@/lib/supabase/lazy";

type ErrorKey = "failed" | "rate" | "test";

function usePush() {
  const locale = useLocale();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);

  useEffect(() => {
    let cancelled = false;
    const refresh = () =>
      void getPushState().then(
        (s) => !cancelled && setState(s),
        () => !cancelled && setState("unsupported"),
      );
    refresh();
    // Powrót z ustawień telefonu po odblokowaniu powiadomień.
    window.addEventListener("focus", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", refresh);
    };
  }, []);

  async function run(action: () => Promise<PushState>) {
    setBusy(true);
    setError(null);
    try {
      setState(await action());
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
  }

  return {
    state,
    busy,
    error,
    setError,
    enable: () => run(() => enablePush(locale)),
    disable: () => run(() => disablePush().then(() => "off" as const)),
  };
}

/** Ustawienia → Powiadomienia. */
export function PushManager() {
  const t = useTranslations("push");
  const { state, busy, error, setError, enable, disable } = usePush();
  const [sent, setSent] = useState(false);

  async function sendTest() {
    setError(null);
    setSent(false);
    const res = await (await loadBrowserClient())?.rpc("send_test_push");
    if (res?.data) setSent(true);
    else setError(res?.error?.code === "P0429" ? "rate" : "test");
  }

  if (!state) return <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />;
  return (
    <div className="space-y-4" data-testid="push-manager" data-state={state}>
      {state === "ios" && (
        <Alert variant="info">
          {t("ios")}{" "}
          <Link href="/install" className="font-medium underline">
            {t("iosLink")}
          </Link>
        </Alert>
      )}
      {state === "unsupported" && <Alert variant="info">{t("unsupported")}</Alert>}
      {state === "denied" && <Alert variant="warning">{t("denied")}</Alert>}
      {state === "off" && (
        <Button onClick={enable} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Bell aria-hidden />}
          {busy ? t("enabling") : t("enable")}
        </Button>
      )}
      {state === "on" && (
        <>
          <Alert variant="success">{t("on")}</Alert>
          <div className="flex flex-wrap gap-3">
            <Button onClick={sendTest} disabled={busy}>
              <Send aria-hidden />
              {t("test")}
            </Button>
            <Button variant="secondary" onClick={disable} disabled={busy}>
              <BellOff aria-hidden />
              {t("disable")}
            </Button>
          </div>
          {sent && <p className="text-sm text-muted-foreground" role="status">{t("testSent")}</p>}
        </>
      )}
      {error && <Alert variant="danger">{t(`errors.${error}`)}</Alert>}
      <p className="text-xs text-muted-foreground">{t("perDevice")}</p>
    </div>
  );
}

/** Dyskretna propozycja nad listą powiadomień; tylko gdy da się włączyć jednym kliknięciem albo po instalacji. */
export function PushOffer() {
  const t = useTranslations("push");
  const { state, busy, error, enable } = usePush();
  if (state !== "off" && state !== "ios") return null;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-4" data-testid="push-offer">
      <p className="min-w-0 flex-1 basis-56 text-sm">{state === "ios" ? t("ios") : t("offer")}</p>
      {state === "ios" ? (
        <Button asChild size="sm" variant="secondary">
          <Link href="/install">{t("iosLink")}</Link>
        </Button>
      ) : (
        <Button size="sm" onClick={enable} disabled={busy}>
          <Bell aria-hidden />
          {busy ? t("enabling") : t("enable")}
        </Button>
      )}
      {error && <p className="w-full text-sm text-danger">{t(`errors.${error}`)}</p>}
    </Card>
  );
}
