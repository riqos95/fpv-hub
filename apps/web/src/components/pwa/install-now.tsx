"use client";

import { CheckCircle2, Download, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { promptInstall } from "./install";
import { useInstallState } from "./install-button";

/** Górna część strony /install: przycisk instalacji jednym kliknięciem albo wskazówka dla tego urządzenia. */
export function InstallNow() {
  const t = useTranslations("install");
  const state = useInstallState();
  const [busy, setBusy] = useState(false);
  if (state === "unknown") return null;
  if (state === "installed") {
    return (
      <Alert variant="success" data-testid="install-done">
        <span className="inline-flex items-center gap-2">
          <CheckCircle2 className="size-4" aria-hidden />
          {t("installed")}
        </span>
      </Alert>
    );
  }
  if (state === "prompt") {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-accent/40 bg-accent-soft p-4" data-testid="install-prompt">
        <p className="min-w-0 flex-1 text-sm">{t("promptBody")}</p>
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await promptInstall();
            setBusy(false);
          }}
          data-testid="install-now"
        >
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
          {t("installNow")}
        </Button>
      </div>
    );
  }
  return (
    <Alert data-testid="install-hint">{state === "ios" ? t("hintIos") : t("hintManual")}</Alert>
  );
}
