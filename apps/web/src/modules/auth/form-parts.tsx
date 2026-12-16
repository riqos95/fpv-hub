"use client";

import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { FormState } from "./form-state";

/** Tłumaczy klucz komunikatu z akcji (dynamiczny, więc poza typowaniem kluczy next-intl). */
export function useMessage() {
  const t = useTranslations();
  return (key: string | undefined | null) => (key ? t(key as never) : null);
}

export function useFieldErrors(state: FormState) {
  const msg = useMessage();
  return (field: string) => {
    if (state.status !== "error") return null;
    const key = state.fieldErrors?.[field];
    return key ? msg(`validation.${key}`) : null;
  };
}

export function SubmitButton({ children, className }: { children: ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} aria-busy={pending} className={className}>
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  const msg = useMessage();
  if (state.status === "error" && state.formError) return <Alert variant="danger">{msg(state.formError)}</Alert>;
  if (state.status === "success") return <Alert variant="success">{msg(state.message)}</Alert>;
  return null;
}

export function formValue(state: FormState, key: string): string | undefined {
  return state.status === "error" ? state.values?.[key] : undefined;
}
