"use client";

import { PASSWORD_MIN_LENGTH } from "@fpv/core";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { forgotPasswordAction, resetPasswordAction } from "./actions";
import { FormMessage, formValue, SubmitButton, useFieldErrors } from "./form-parts";
import { IDLE } from "./form-state";

export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const [state, action] = useActionState(forgotPasswordAction, IDLE);
  const err = useFieldErrors(state);
  if (state.status === "success") return <FormMessage state={state} />;
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      <Field id="email" label={t("fields.email")} error={err("email")}>
        <Input {...fieldAria("email", err("email"))} type="email" autoComplete="email" required defaultValue={formValue(state, "email")} />
      </Field>
      <SubmitButton className="w-full">{t("forgot.submit")}</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const t = useTranslations("auth");
  const [state, action] = useActionState(resetPasswordAction, IDLE);
  const err = useFieldErrors(state);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      <Field id="password" label={t("fields.newPassword")} hint={t("register.passwordHint", { min: PASSWORD_MIN_LENGTH })} error={err("password")}>
        <Input {...fieldAria("password", err("password"), true)} type="password" autoComplete="new-password" required />
      </Field>
      <Field id="passwordConfirm" label={t("fields.passwordConfirm")} error={err("passwordConfirm")}>
        <Input {...fieldAria("passwordConfirm", err("passwordConfirm"))} type="password" autoComplete="new-password" required />
      </Field>
      <SubmitButton className="w-full">{t("reset.submit")}</SubmitButton>
    </form>
  );
}
