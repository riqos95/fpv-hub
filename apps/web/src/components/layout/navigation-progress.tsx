"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** Pasek u góry od dotknięcia odnośnika do pokazania nowej strony (telefon od razu „odpowiada”). */
export function NavigationProgress() {
  const key = `${usePathname()}?${useSearchParams()}`;
  const [pending, setPending] = useState(false);

  // Nowy adres = strona gotowa.
  useEffect(() => () => setPending(false), [key]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Faza przechwytywania: Link z Next.js sam wywołuje preventDefault.
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a?.href || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const to = new URL(a.href);
      if (to.origin !== location.origin || to.pathname + to.search === location.pathname + location.search) return;
      setPending(true);
      clearTimeout(timer);
      timer = setTimeout(() => setPending(false), 15_000);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  if (!pending) return null;
  return <div className="nav-progress print:hidden" data-testid="nav-progress" aria-hidden />;
}
