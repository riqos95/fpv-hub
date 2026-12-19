"use client";

import { useEffect } from "react";
// Przechwycenie beforeinstallprompt od pierwszego załadowania (przycisk „Zainstaluj aplikację”).
import "./install";

/**
 * Rejestruje /sw.js (tylko build produkcyjny — w trybie dev SW przeszkadzałby w HMR).
 * Strategia cache opisana w public/sw.js i docs/architecture.md.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Brak SW nie psuje aplikacji — działa ona wtedy jak zwykła strona.
      });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}
