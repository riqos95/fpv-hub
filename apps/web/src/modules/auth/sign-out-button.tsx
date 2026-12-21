"use client";

import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "@/i18n/navigation";
import { loadBrowserClient } from "@/lib/supabase/lazy";
import { disablePush } from "@/components/pwa/push";
import { cn } from "@/lib/utils";
import { signOutAction, signOutOnServer } from "./actions";

/**
 * Formularz wylogowania. Z JavaScriptem: serwer unieważnia sesję, potem klient czyści swój stan
 * (menu od razu pokazuje „Zaloguj”) i przechodzi na stronę główną. Bez JS działa zwykła akcja formularza.
 */
export function SignOutForm({ children, onDone }: { children: (pending: boolean) => ReactNode; onDone?: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    startTransition(async () => {
      // To urządzenie nie może dalej dostawać powiadomień wylogowanej osoby (najwyżej 2 s czekania).
      await Promise.race([disablePush().catch(() => undefined), new Promise((r) => setTimeout(r, 2000))]);
      await signOutOnServer();
      await (await loadBrowserClient())?.auth.signOut({ scope: "local" });
      onDone?.();
      router.replace("/");
      router.refresh();
    });
  }

  return (
    <form action={signOutAction} onSubmit={onSubmit}>
      {children(pending)}
    </form>
  );
}

/** Widoczny przycisk „Wyloguj” z tekstem (ustawienia, szuflada „Więcej” na telefonie). */
export function SignOutButton({ className, onDone }: { className?: string; onDone?: () => void }) {
  const t = useTranslations("account");
  return (
    <SignOutForm onDone={onDone}>
      {(pending) => (
        <button
          type="submit"
          disabled={pending}
          data-testid="sign-out"
          className={cn(
            "flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-surface-2 hover:text-foreground disabled:opacity-60",
            className,
          )}
        >
          <LogOut className="size-4" aria-hidden />
          {t("logout")}
        </button>
      )}
    </SignOutForm>
  );
}
