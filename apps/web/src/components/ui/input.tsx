import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const fieldBase =
  "w-full rounded-md border border-border bg-background/60 px-3 text-sm text-foreground placeholder:text-muted-foreground/70 transition-colors focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 aria-[invalid=true]:border-danger";

/*
 * Autouzupełnianie przeglądarki domyślnie wyłączone: pola typu „Nazwa” (miejscówki, buildu, części)
 * przeglądarki brały za imię i nazwisko i podsuwały dane osobowe z kontaktów (np. iPhone).
 * Pola logowania i rejestracji ustawiają własne wartości (email, current-password, new-password, username).
 */
export function Input({ className, autoComplete = "off", ...props }: ComponentProps<"input">) {
  return <input className={cn(fieldBase, "h-10", className)} autoComplete={autoComplete} {...props} />;
}

export function Textarea({ className, autoComplete = "off", ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(fieldBase, "min-h-28 py-2", className)} autoComplete={autoComplete} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(fieldBase, "h-10 appearance-none bg-surface", className)} {...props} />;
}

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("text-sm font-medium", className)} {...props} />;
}
