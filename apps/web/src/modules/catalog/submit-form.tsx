"use client";

import type { SpecField } from "@fpv/core";
import { Loader2, Send, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { useMessage } from "@/modules/auth/form-parts";
import { deleteSubmissionAction, submitComponentAction } from "./actions";
import { type PhotoChoice, PhotoPicker } from "./photo-field";
import { uploadComponentPhoto } from "./photo-upload";

export type SubmitCategory = { id: string; name: string; fields: SpecField[] };

const EMPTY = { categoryId: "", name: "", manufacturer: "", sourceUrl: "", pricePln: "", description: "", specs: {} as Record<string, string> };

/** Formularz zgłoszenia części. Zgłoszenie trafia do moderacji (status ustawia baza). */
export function SubmitComponentForm({ categories }: { categories: SubmitCategory[] }) {
  const t = useTranslations("catalog.submit");
  const tf = useTranslations("admin.components");
  const locale = useLocale();
  const msg = useMessage();
  const router = useRouter();
  const [v, setV] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [photo, setPhoto] = useState<PhotoChoice>({ file: null, own: false });
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoWarning, setPhotoWarning] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fields = categories.find((c) => c.id === v.categoryId)?.fields ?? [];

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSent(false);
    setPhotoWarning(null);
    setPhotoError(null);
    if (photo.file && !photo.own) {
      setPhotoError(t("photoOwnRequired"));
      return;
    }
    start(async () => {
      const res = await submitComponentAction(v);
      if (!res.ok) {
        setErrors(Object.fromEntries(Object.entries(res.fieldErrors ?? {}).map(([k, m]) => [k, msg(`validation.${m}`) ?? m])));
        setError(res.error ? msg(res.error) : res.fieldErrors ? msg("admin.errors.fix") : null);
        return;
      }
      // Zdjęcie po utworzeniu zgłoszenia (folder <uid>/<id części>/); błąd zdjęcia nie cofa zgłoszenia.
      if (photo.file) {
        const err = await uploadComponentPhoto(res.id, photo.file);
        if (err) setPhotoWarning(`${t("photoFailed")} ${msg(err) ?? ""}`.trim());
      }
      setErrors({});
      setV(EMPTY);
      setPhoto({ file: null, own: false });
      setSent(true);
      router.refresh();
    });
  }

  return (
    <form className="space-y-4" onSubmit={submit} data-testid="submit-component-form" noValidate>
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="sub-category" label={tf("category")} error={errors.categoryId}>
          <Select {...fieldAria("sub-category", errors.categoryId)} value={v.categoryId} onChange={(e) => setV({ ...v, categoryId: e.target.value, specs: {} })}>
            <option value="">{tf("chooseCategory")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="sub-manufacturer" label={tf("manufacturer")} error={errors.manufacturer}>
          <Input {...fieldAria("sub-manufacturer", errors.manufacturer)} value={v.manufacturer} maxLength={80} onChange={(e) => setV({ ...v, manufacturer: e.target.value })} />
        </Field>
        <Field id="sub-model" label={tf("name")} error={errors.name}>
          <Input {...fieldAria("sub-model", errors.name)} value={v.name} maxLength={120} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field id="sub-source" label={t("source")} hint={t("sourceHint")} error={errors.sourceUrl}>
          <Input
            {...fieldAria("sub-source", errors.sourceUrl, true)}
            type="url"
            inputMode="url"
            placeholder="https://"
            value={v.sourceUrl}
            maxLength={500}
            onChange={(e) => setV({ ...v, sourceUrl: e.target.value })}
          />
        </Field>
        <Field id="sub-price" label={t("price")} hint={t("priceHint")} error={errors.pricePln}>
          <Input {...fieldAria("sub-price", errors.pricePln, true)} inputMode="decimal" value={v.pricePln} maxLength={12} onChange={(e) => setV({ ...v, pricePln: e.target.value })} />
        </Field>
      </div>
      {fields.length > 0 && (
        <fieldset className="space-y-3 rounded-md border border-border p-4">
          <legend className="px-1 text-sm font-medium">{tf("specs")}</legend>
          <p className="text-xs text-muted-foreground">{t("specsHint")}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map((f) => {
              const id = `sub-spec-${f.key}`;
              const err = errors[`spec.${f.key}`];
              const label = `${f.label[locale === "en" ? "en" : "pl"]}${f.unit ? ` (${f.unit})` : ""}`;
              const value = v.specs[f.key] ?? "";
              const set = (val: string) => setV({ ...v, specs: { ...v.specs, [f.key]: val } });
              return (
                <Field key={f.key} id={id} label={label} error={err}>
                  {f.type === "boolean" ? (
                    <Select {...fieldAria(id, err)} value={value} onChange={(e) => set(e.target.value)}>
                      <option value="">{tf("specUnknown")}</option>
                      <option value="true">{tf("yes")}</option>
                      <option value="false">{tf("no")}</option>
                    </Select>
                  ) : (
                    <Input {...fieldAria(id, err)} inputMode={f.type === "number" ? "decimal" : undefined} value={value} maxLength={200} onChange={(e) => set(e.target.value)} />
                  )}
                </Field>
              );
            })}
          </div>
        </fieldset>
      )}
      <Field id="sub-description" label={t("note")} hint={t("noteHint")} error={errors.description}>
        <Textarea {...fieldAria("sub-description", errors.description, true)} rows={3} maxLength={1000} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
      </Field>
      <PhotoPicker value={photo} onChange={setPhoto} error={photoError} />
      {error && <Alert variant="danger">{error}</Alert>}
      {photoWarning && <Alert variant="warning">{photoWarning}</Alert>}
      {sent && (
        <Alert variant="success" data-testid="submit-component-sent">
          {t("sent")}
        </Alert>
      )}
      <Button type="submit" disabled={pending} data-testid="submit-component">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
        {t("submit")}
      </Button>
    </form>
  );
}

/** Usunięcie własnego niezatwierdzonego zgłoszenia. */
export function DeleteSubmissionButton({ componentId }: { componentId: string }) {
  const t = useTranslations("catalog.submit");
  const msg = useMessage();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="text-danger hover:text-danger"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(t("deleteConfirm"))) return;
          setError(null);
          start(async () => {
            const res = await deleteSubmissionAction(componentId);
            if (!res.ok) setError(msg(res.error));
            else router.refresh();
          });
        }}
        data-testid="submission-delete"
      >
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
        {t("delete")}
      </Button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}
