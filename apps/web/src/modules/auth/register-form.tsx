"use client";

import { PASSWORD_MIN_LENGTH } from "@fpv/core";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { signUpAction } from "./actions";
import { FormMessage, formValue, SubmitButton, useFieldErrors } from "./form-parts";
import { IDLE } from "./form-state";

export function RegisterForm() {
  const t = useTranslations("auth");
  const [state, action] = useActionState(signUpAction, IDLE);
  const err = useFieldErrors(state);

  if (state.status === "success") return <FormMessage state={state} />;

  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      <Field id="username" label={t("fields.username")} hint={t("register.usernameHint")} error={err("username")}>
        <Input
          {...fieldAria("username", err("username"), true)}
          autoComplete="username"
          required
          minLength={3}
          maxLength={24}
          pattern="[a-zA-Z0-9_]{3,24}"
          defaultValue={formValue(state, "username")}
        />
      </Field>
      <Field id="email" label={t("fields.email")} error={err("email")}>
        <Input {...fieldAria("email", err("email"))} type="email" autoComplete="email" required defaultValue={formValue(state, "email")} />
      </Field>
      <Field id="password" label={t("fields.password")} hint={t("register.passwordHint", { min: PASSWORD_MIN_LENGTH })} error={err("password")}>
        <Input {...fieldAria("password", err("password"), true)} type="password" autoComplete="new-password" required minLength={PASSWORD_MIN_LENGTH} />
      </Field>
      <Field id="passwordConfirm" label={t("fields.passwordConfirm")} error={err("passwordConfirm")}>
        <Input {...fieldAria("passwordConfirm", err("passwordConfirm"))} type="password" autoComplete="new-password" required />
      </Field>
      <div className="space-y-1">
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="acceptTerms"
            className="mt-0.5 size-4 accent-[var(--accent)]"
            aria-invalid={err("acceptTerms") ? true : undefined}
            aria-describedby={err("acceptTerms") ? "acceptTerms-error" : undefined}
          />
          <span className="text-muted-foreground">{t("register.terms")}</span>
        </label>
        {err("acceptTerms") && (
          <p id="acceptTerms-error" role="alert" className="text-xs text-danger">
            {err("acceptTerms")}
          </p>
        )}
      </div>
      <SubmitButton className="w-full">{t("register.submit")}</SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        {t("register.haveAccount")}{" "}
        <Link href="/auth/login" className="font-medium text-accent hover:underline">
          {t("register.toLogin")}
        </Link>
      </p>
    </form>
  );
}
