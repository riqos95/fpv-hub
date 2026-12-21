"use client";

/**
 * Stan instalacji aplikacji (PWA) wspólny dla przycisków „Zainstaluj aplikację”.
 * Zdarzenie beforeinstallprompt przychodzi raz, zwykle tuż po załadowaniu strony, więc
 * przechwytujemy je przy załadowaniu modułu (importuje go ServiceWorkerRegister w layoucie),
 * a nie dopiero przy otwarciu menu.
 *  - "installed": strona działa już jako aplikacja (tryb standalone) albo właśnie ją zainstalowano,
 *  - "prompt": przeglądarka pozwala zainstalować jednym kliknięciem (Chrome/Edge/Samsung Internet),
 *  - "ios": iPhone/iPad — instalacja ręczna przez Udostępnij → Do ekranu początkowego,
 *  - "manual": inna przeglądarka — instrukcja na stronie /install,
 *  - "unknown": render na serwerze (przed hydracją).
 */
export type InstallState = "unknown" | "installed" | "prompt" | "ios" | "manual";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: InstallPromptEvent | null = null;
let justInstalled = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    // Bez paska przeglądarki: instalację proponujemy przyciskiem w menu.
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    justInstalled = true;
    emit();
  });
}

export function isStandalone(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS udaje Maca: rozpoznajemy go po ekranie dotykowym.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function getInstallState(): InstallState {
  if (justInstalled || isStandalone()) return "installed";
  if (deferred) return "prompt";
  if (isIos()) return "ios";
  return "manual";
}

export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener);
  const media = window.matchMedia?.("(display-mode: standalone)");
  media?.addEventListener?.("change", listener);
  return () => {
    listeners.delete(listener);
    media?.removeEventListener?.("change", listener);
  };
}

export const getServerInstallState = (): InstallState => "unknown";

/** Otwiera systemowe okno instalacji. Zwraca true, gdy użytkownik zainstalował aplikację. */
export async function promptInstall(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;
  // Zdarzenia można użyć tylko raz.
  deferred = null;
  await event.prompt();
  const { outcome } = await event.userChoice.catch(() => ({ outcome: "dismissed" as const }));
  if (outcome === "accepted") justInstalled = true;
  emit();
  return outcome === "accepted";
}
