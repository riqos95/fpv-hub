"use client";

import { EXPERIENCE_LEVELS, FLYING_STYLES, PROFILE_LIMITS } from "@fpv/core";
import type { Profile } from "@fpv/db";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Field, fieldAria } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormMessage, formValue, SubmitButton, useFieldErrors } from "@/modules/auth/form-parts";
import { IDLE } from "@/modules/auth/form-state";
import { updateProfileAction } from "./actions";

export function ProfileForm({ profile }: { profile: Profile }) {
  const t = useTranslations();
  const [state, action] = useActionState(updateProfileAction, IDLE);
  const err = useFieldErrors(state);
  const v = (key: string, fallback: string | null) => formValue(state, key) ?? fallback ?? "";

  return (
    <form action={action} className="grid gap-4 md:grid-cols-2" noValidate>
      <div className="md:col-span-2">
        <FormMessage state={state} />
      </div>
      <Field id="username" label={t("auth.fields.username")} hint={t("auth.register.usernameHint")} error={err("username")}>
        <Input {...fieldAria("username", err("username"), true)} required maxLength={24} defaultValue={v("username", profile.username)} />
      </Field>
      <Field id="displayName" label={t("profile.fields.displayName")} error={err("displayName")}>
        <Input {...fieldAria("displayName", err("displayName"))} maxLength={PROFILE_LIMITS.displayName} defaultValue={v("displayName", profile.display_name)} />
      </Field>
      <div className="md:col-span-2">
        <Field id="bio" label={t("profile.fields.bio")} hint={t("profile.fields.bioHint", { max: PROFILE_LIMITS.bio })} error={err("bio")}>
          <Textarea {...fieldAria("bio", err("bio"), true)} maxLength={PROFILE_LIMITS.bio} defaultValue={v("bio", profile.bio)} />
        </Field>
      </div>
      <Field id="location" label={t("profile.fields.location")} hint={t("profile.fields.locationHint")} error={err("location")}>
        <Input {...fieldAria("location", err("location"), true)} maxLength={PROFILE_LIMITS.location} defaultValue={v("location", profile.location)} />
      </Field>
      <Field id="experienceLevel" label={t("profile.fields.experience")} error={err("experienceLevel")}>
        <Select {...fieldAria("experienceLevel", err("experienceLevel"))} defaultValue={v("experienceLevel", profile.experience_level)}>
          <option value="">{t("profile.fields.notSet")}</option>
          {EXPERIENCE_LEVELS.map((l) => (
            <option key={l} value={l}>
              {t(`domain.experience.${l}`)}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="favoriteStyle" label={t("profile.fields.favoriteStyle")} error={err("favoriteStyle")}>
        <Select {...fieldAria("favoriteStyle", err("favoriteStyle"))} defaultValue={v("favoriteStyle", profile.favorite_style)}>
          <option value="">{t("profile.fields.notSet")}</option>
          {FLYING_STYLES.map((s) => (
            <option key={s} value={s}>
              {t(`domain.style.${s}`)}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex items-end md:col-span-2">
        <SubmitButton>{t("profile.save")}</SubmitButton>
      </div>
    </form>
  );
}
