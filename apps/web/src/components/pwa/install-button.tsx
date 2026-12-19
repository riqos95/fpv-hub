"use client";

import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { getInstallState, getServerInstallState, promptInstall, subscribeInstall } from "./install";

export function useInstallState() {
  return useSyncExternalStore(subscribeInstall, getInstallState, getServerInstallState);
}

/**
 * „Zainstaluj aplikację” w menu. Gdy przeglądarka na to pozwala — systemowe okno instalacji;
 * w pozostałych przypadkach (iPhone, inne przeglądarki) — strona /install z instrukcją.
 * Ukryty, gdy aplikacja już działa jako zainstalowana.
 */
export function InstallAppLink({ className, onClick, compactLabel = false }: { className?: string; onClick?: () => void; compactLabel?: boolean }) {
  const t = useTranslations("install");
  const state = useInstallState();
  const pathname = usePathname();
  if (state === "installed") return null;
  const active = pathname === "/install";
  return (
    <Link
      href="/install"
      onClick={(e) => {
        onClick?.();
        if (state === "prompt") {
          e.preventDefault();
          void promptInstall();
        }
      }}
      title={t("cta")}
      aria-current={active ? "page" : undefined}
      className={cn("flex items-center gap-3 rounded-md text-sm font-medium", active ? "text-accent" : "text-muted-foreground hover:bg-surface-2 hover:text-foreground", className)}
      data-testid="install-link"
      data-install-state={state}
    >
      <Download className="size-5 shrink-0" aria-hidden />
      <span className={cn(compactLabel && "sr-only lg:not-sr-only")}>{t("cta")}</span>
    </Link>
  );
}
