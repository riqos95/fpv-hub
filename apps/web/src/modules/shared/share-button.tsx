"use client";

import { Check, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Status = "idle" | "copied" | "failed";

/**
 * Udostępnianie linku: systemowe menu (Web Share API, głównie telefony),
 * a gdy go nie ma – kopiowanie linku do schowka. Bez zewnętrznych usług i skryptów.
 */
export function ShareButton({
  title,
  text,
  path,
  className,
  size = "sm",
}: {
  title: string;
  /** Krótki opis dołączany do linku (np. wynik quizu). */
  text?: string;
  /** Ścieżka do udostępnienia (domyślnie bieżąca strona). */
  path?: string;
  className?: string;
  size?: "sm" | "default";
}) {
  const t = useTranslations("share");
  const [status, setStatus] = useState<Status>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function show(next: Status) {
    setStatus(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("idle"), 2500);
  }

  async function onShare() {
    const url = new URL(path ?? window.location.pathname, window.location.origin).href;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (e) {
        // Anulowanie przez użytkownika: nic nie robimy. Inne błędy: próbujemy schowka.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text ? `${text} ${url}` : url);
      show("copied");
    } catch {
      show("failed");
    }
  }

  return (
    <span className="inline-flex items-center gap-2 print:hidden">
      <Button type="button" variant="outline" size={size} onClick={onShare} className={className} data-testid="share-button">
        {status === "copied" ? <Check aria-hidden /> : <Share2 aria-hidden />}
        {t("button")}
      </Button>
      <span role="status" aria-live="polite" className="text-xs text-muted-foreground" data-testid="share-status">
        {status === "copied" ? t("copied") : status === "failed" ? t("failed") : ""}
      </span>
    </span>
  );
}
