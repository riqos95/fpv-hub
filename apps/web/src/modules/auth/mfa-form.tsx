"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { verifyMfaAction } from "./actions";
import { FormMessage, SubmitButton, useFieldErrors } from "./form-parts";
import { IDLE } from "./form-state";

export function MfaForm({ next }: { next: string }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(verifyMfaAction, IDLE);
  const err = useFieldErrors(state);
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage state={state} />
      <Field id="code" label={t("fields.totpCode")} error={err("code")}>
        <Input
          {...fieldAria("code", err("code"))}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
          className="text-center font-mono text-lg tracking-[0.5em]"
        />
      </Field>
      <SubmitButton className="w-full">{t("mfa.submit")}</SubmitButton>
    </form>
  );
}
