"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { signInAction } from "./actions";
import { FormMessage, formValue, SubmitButton, useFieldErrors } from "./form-parts";
import { IDLE } from "./form-state";

export function LoginForm({ next }: { next: string }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(signInAction, IDLE);
  const err = useFieldErrors(state);

  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormMessage state={state} />
      <Field id="email" label={t("fields.email")} error={err("email")}>
        <Input {...fieldAria("email", err("email"))} type="email" autoComplete="email" required defaultValue={formValue(state, "email")} />
      </Field>
      <Field id="password" label={t("fields.password")} error={err("password")}>
        <Input {...fieldAria("password", err("password"))} type="password" autoComplete="current-password" required />
      </Field>
      <div className="flex justify-end">
        <Link href="/auth/forgot-password" className="text-xs text-accent hover:underline">
          {t("login.forgot")}
        </Link>
      </div>
      <SubmitButton className="w-full">{t("login.submit")}</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        {t("login.noAccount")}{" "}
        <Link href="/auth/register" className="font-medium text-accent hover:underline">
          {t("login.toRegister")}
        </Link>
      </p>
    </form>
  );
}
