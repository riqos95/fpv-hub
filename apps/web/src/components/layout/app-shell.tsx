import { useTranslations } from "next-intl";
import { type ReactNode, Suspense } from "react";
import { PushSync } from "@/components/pwa/push-sync";
import { VisitTracker } from "./visit-tracker";
import { SessionProvider } from "@/lib/session";
import { BottomNav } from "./bottom-nav";
import { MobileHeader } from "./mobile-header";
import { NavigationProgress } from "./navigation-progress";
import { Sidebar } from "./sidebar";

export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  return (
    <SessionProvider>
      <Suspense>
        <NavigationProgress />
      </Suspense>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-accent px-3 py-2 text-accent-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        {t("nav.skipToContent")}
      </a>
      <Sidebar />
      <div className="md:pl-20 lg:pl-(--sidebar-width) print:pl-0">
        <MobileHeader />
        <main
          id="main"
          className="mx-auto w-full max-w-[1600px] px-4 pb-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom)+1.5rem)] pt-5 sm:px-6 md:pb-10 md:pt-8 lg:px-10 print:p-0"
        >
          {children}
        </main>
        <footer className="print:hidden mx-auto hidden max-w-[1600px] px-10 pb-8 text-xs text-muted-foreground md:block">
          {t("footer.disclaimer")}
        </footer>
      </div>
      <BottomNav />
      <PushSync />
      <VisitTracker />
    </SessionProvider>
  );
}
