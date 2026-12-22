"use client";

import type { SpecField } from "@fpv/core";
import { Loader2, Save, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { useMessage } from "@/modules/auth/form-parts";
import {
  deleteCategoryAction,
  deleteComponentAction,
  deleteNewsAction,
  type FormResult,
  saveCategoryAction,
  saveComponentAction,
  saveNewsAction,
} from "./actions";
import { PartSearch } from "./part-data";
import { useRunAction } from "./controls";

/** Wspólny stan formularza: zapis, błędy pól (klucze validation.*), błąd ogólny. */
function useSave(onSaved?: (res: Extract<FormResult, { ok: true }>) => void) {
  const router = useRouter();
  const msg = useMessage();
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  function save(fn: () => Promise<FormResult>) {
    setError(null);
    setSaved(false);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setErrors(Object.fromEntries(Object.entries(res.fieldErrors ?? {}).map(([k, v]) => [k, msg(`validation.${v}`) ?? v])));
        setError(res.error ? msg(res.error) : res.fieldErrors ? msg("admin.errors.fix") : null);
        return;
      }
      setErrors({});
      setSaved(true);
      onSaved?.(res);
      router.refresh();
    });
  }
  return { pending, errors, error, saved, save };
}

function SaveBar({ pending, saved, error, onDelete, deletePending, testId }: {
  pending: boolean;
  saved: boolean;
  error: string | null;
  onDelete?: () => void;
  deletePending?: boolean;
  testId: string;
}) {
  const t = useTranslations("admin.actions");
  return (
    <div className="space-y-3">
      {error && <Alert variant="danger">{error}</Alert>}
      {saved && !error && <Alert variant="success">{t("saved")}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending} data-testid={`${testId}-save`}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
          {t("save")}
        </Button>
        {onDelete && (
          <Button type="button" variant="ghost" className="text-danger hover:text-danger" disabled={deletePending} onClick={onDelete} data-testid={`${testId}-delete`}>
            <Trash2 aria-hidden />
            {t("delete")}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Potwierdzenie usunięcia (bez okna przeglądarki: działa też w PWA i testach). */
function useConfirmDelete(fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) {
  const { pending, error, run } = useRunAction();
  const [armed, setArmed] = useState(false);
  return {
    pending,
    error,
    armed,
    trigger: () => (armed ? run(fn, after) : setArmed(true)),
    cancel: () => setArmed(false),
  };
}

function DeleteConfirm({ armed, onCancel, onConfirm, pending }: { armed: boolean; onCancel: () => void; onConfirm: () => void; pending: boolean }) {
  const t = useTranslations("admin.actions");
  if (!armed) return null;
  return (
    <Alert variant="warning">
      <p>{t("deleteAsk")}</p>
      <div className="mt-2 flex gap-2">
        <Button type="button" size="sm" className="bg-danger text-white hover:bg-danger/85" disabled={pending} onClick={onConfirm} data-testid="confirm-delete">
          {t("deleteConfirm")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </Alert>
  );
}

// ---------------------------------------------------------------- aktualności

export type NewsInitial = { id: string | null; title: string; body: string; linkUrl: string; published: boolean };

export function NewsForm({ initial, onDone }: { initial: NewsInitial; onDone?: () => void }) {
  const t = useTranslations("admin.news");
  const [v, setV] = useState(initial);
  const { pending, errors, error, saved, save } = useSave(() => {
    if (!initial.id) setV({ id: null, title: "", body: "", linkUrl: "", published: true });
    onDone?.();
  });
  const del = useConfirmDelete(() => deleteNewsAction(initial.id!), onDone);
  const p = initial.id ? `news-${initial.id.slice(0, 8)}` : "news-new";
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(() => saveNewsAction({ title: v.title, body: v.body, linkUrl: v.linkUrl, published: v.published }, initial.id));
      }}
      data-testid={initial.id ? "news-edit-form" : "news-form"}
    >
      <Field id={`${p}-title`} label={t("fieldTitle")} error={errors.title}>
        <Input {...fieldAria(`${p}-title`, errors.title)} value={v.title} maxLength={120} onChange={(e) => setV({ ...v, title: e.target.value })} />
      </Field>
      <Field id={`${p}-body`} label={t("fieldBody")} hint={t("bodyHint")} error={errors.body}>
        <Textarea {...fieldAria(`${p}-body`, errors.body, true)} value={v.body} maxLength={1000} rows={4} onChange={(e) => setV({ ...v, body: e.target.value })} />
      </Field>
      <Field id={`${p}-link`} label={t("fieldLink")} hint={t("linkHint")} error={errors.linkUrl}>
        <Input {...fieldAria(`${p}-link`, errors.linkUrl, true)} type="url" inputMode="url" value={v.linkUrl} maxLength={500} placeholder="https://" onChange={(e) => setV({ ...v, linkUrl: e.target.value })} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={v.published} onChange={(e) => setV({ ...v, published: e.target.checked })} />
        {t("published")}
      </label>
      <DeleteConfirm armed={del.armed} onCancel={del.cancel} onConfirm={del.trigger} pending={del.pending} />
      {del.error && <Alert variant="danger">{del.error}</Alert>}
      <SaveBar pending={pending} saved={saved} error={error} onDelete={initial.id ? del.trigger : undefined} deletePending={del.pending} testId="news" />
    </form>
  );
}

// ---------------------------------------------------------------- kategorie

export type CategoryInitial = {
  id: string | null;
  slug: string;
  namePl: string;
  nameEn: string;
  position: number;
  isActive: boolean;
  icon?: string;
  specFields?: string;
};

export function CategoryForm({ kind, initial }: { kind: "component" | "article"; initial: CategoryInitial }) {
  const t = useTranslations("admin.categories");
  const [v, setV] = useState(initial);
  const { pending, errors, error, saved, save } = useSave(() => {
    if (!initial.id) setV({ ...initial });
  });
  const del = useConfirmDelete(() => deleteCategoryAction(kind, initial.id!));
  const p = `${kind}-${initial.id?.slice(0, 8) ?? "new"}`;
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        save(() => saveCategoryAction(kind, { ...v, specFields: v.specFields ?? "" }, initial.id));
      }}
      data-testid={`category-form-${p}`}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field id={`${p}-slug`} label={t("slug")} error={errors.slug}>
          <Input {...fieldAria(`${p}-slug`, errors.slug)} value={v.slug} maxLength={40} onChange={(e) => setV({ ...v, slug: e.target.value })} />
        </Field>
        <Field id={`${p}-pl`} label={t("namePl")} error={errors.namePl}>
          <Input {...fieldAria(`${p}-pl`, errors.namePl)} value={v.namePl} maxLength={60} onChange={(e) => setV({ ...v, namePl: e.target.value })} />
        </Field>
        <Field id={`${p}-en`} label={t("nameEn")} error={errors.nameEn}>
          <Input {...fieldAria(`${p}-en`, errors.nameEn)} value={v.nameEn} maxLength={60} onChange={(e) => setV({ ...v, nameEn: e.target.value })} />
        </Field>
        <Field id={`${p}-pos`} label={t("position")} error={errors.position}>
          <Input {...fieldAria(`${p}-pos`, errors.position)} type="number" min={0} max={9999} value={v.position} onChange={(e) => setV({ ...v, position: Number(e.target.value) })} />
        </Field>
      </div>
      {kind === "component" && (
        <>
          <Field id={`${p}-icon`} label={t("icon")} hint={t("iconHint")} error={errors.icon}>
            <Input {...fieldAria(`${p}-icon`, errors.icon, true)} value={v.icon ?? ""} maxLength={40} onChange={(e) => setV({ ...v, icon: e.target.value })} />
          </Field>
          <Field id={`${p}-spec`} label={t("specFields")} hint={t("specHint")} error={errors.specFields}>
            <Textarea
              {...fieldAria(`${p}-spec`, errors.specFields, true)}
              className="font-mono text-xs"
              rows={6}
              spellCheck={false}
              value={v.specFields ?? ""}
              onChange={(e) => setV({ ...v, specFields: e.target.value })}
            />
          </Field>
        </>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} />
        {t("active")}
      </label>
      <DeleteConfirm armed={del.armed} onCancel={del.cancel} onConfirm={del.trigger} pending={del.pending} />
      {del.error && <Alert variant="danger">{del.error}</Alert>}
      <SaveBar pending={pending} saved={saved} error={error} onDelete={initial.id ? del.trigger : undefined} deletePending={del.pending} testId="category" />
    </form>
  );
}

// ---------------------------------------------------------------- komponenty

export type ComponentCategoryOption = { id: string; name: string; fields: SpecField[] };
export type ComponentInitial = {
  id: string | null;
  categoryId: string;
  name: string;
  manufacturer: string;
  pricePln: string;
  description: string;
  compatibility: string;
  sourceUrl: string;
  isDemo: boolean;
  verified: boolean;
  specs: Record<string, string>;
};

export function ComponentForm({ categories, initial }: { categories: ComponentCategoryOption[]; initial: ComponentInitial }) {
  const t = useTranslations("admin.components");
  const locale = useLocale();
  const router = useRouter();
  const [v, setV] = useState(initial);
  const { pending, errors, error, saved, save } = useSave((res) => {
    if (!initial.id && res.id) router.replace(`/admin/components/${res.id}`);
  });
  const del = useConfirmDelete(() => deleteComponentAction(initial.id!), () => router.replace("/admin/components"));
  const fields = categories.find((c) => c.id === v.categoryId)?.fields ?? [];
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(() =>
          saveComponentAction(
            {
              categoryId: v.categoryId,
              name: v.name,
              manufacturer: v.manufacturer,
              pricePln: v.pricePln,
              description: v.description,
              compatibility: v.compatibility,
              sourceUrl: v.sourceUrl,
              isDemo: v.isDemo,
              verified: v.verified,
              specs: v.specs,
            },
            initial.id,
          ),
        );
      }}
      data-testid="component-form"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field id="cmp-category" label={t("category")} error={errors.categoryId}>
          <Select {...fieldAria("cmp-category", errors.categoryId)} value={v.categoryId} onChange={(e) => setV({ ...v, categoryId: e.target.value })}>
            <option value="">{t("chooseCategory")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="cmp-price" label={t("price")} hint={t("priceHint")} error={errors.pricePln}>
          <Input {...fieldAria("cmp-price", errors.pricePln, true)} inputMode="decimal" value={v.pricePln} onChange={(e) => setV({ ...v, pricePln: e.target.value })} />
        </Field>
        <Field id="cmp-model" label={t("name")} error={errors.name}>
          <Input {...fieldAria("cmp-model", errors.name)} value={v.name} maxLength={120} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field id="cmp-manufacturer" label={t("manufacturer")} error={errors.manufacturer}>
          <Input {...fieldAria("cmp-manufacturer", errors.manufacturer)} value={v.manufacturer} maxLength={80} onChange={(e) => setV({ ...v, manufacturer: e.target.value })} />
        </Field>
      </div>
      {fields.length > 0 && (
        <fieldset className="space-y-3 rounded-md border border-border p-4">
          <legend className="px-1 text-sm font-medium">{t("specs")}</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map((f) => {
              const id = `cmp-spec-${f.key}`;
              const err = errors[`spec.${f.key}`];
              const label = `${f.label[locale === "en" ? "en" : "pl"]}${f.unit ? ` (${f.unit})` : ""}`;
              const value = v.specs[f.key] ?? "";
              const set = (val: string) => setV({ ...v, specs: { ...v.specs, [f.key]: val } });
              return (
                <Field key={f.key} id={id} label={label} error={err}>
                  {f.type === "boolean" ? (
                    <Select {...fieldAria(id, err)} value={value} onChange={(e) => set(e.target.value)}>
                      <option value="">{t("specUnknown")}</option>
                      <option value="true">{t("yes")}</option>
                      <option value="false">{t("no")}</option>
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
      <Field id="cmp-description" label={t("fieldDescription")} error={errors.description}>
        <Textarea {...fieldAria("cmp-description", errors.description)} rows={4} maxLength={5000} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
      </Field>
      <Field id="cmp-compat" label={t("compatibility")} error={errors.compatibility}>
        <Textarea {...fieldAria("cmp-compat", errors.compatibility)} rows={2} maxLength={2000} value={v.compatibility} onChange={(e) => setV({ ...v, compatibility: e.target.value })} />
      </Field>
      <Field id="cmp-source" label={t("sourceUrl")} hint={t("sourceUrlHint")} error={errors.sourceUrl}>
        <Input {...fieldAria("cmp-source", errors.sourceUrl, true)} type="url" inputMode="url" maxLength={500} value={v.sourceUrl} onChange={(e) => setV({ ...v, sourceUrl: e.target.value })} />
      </Field>
      <PartSearch manufacturer={v.manufacturer} name={v.name} />
      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={v.isDemo} onChange={(e) => setV({ ...v, isDemo: e.target.checked })} data-testid="cmp-demo" />
          {t("isDemo")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={v.verified} onChange={(e) => setV({ ...v, verified: e.target.checked })} />
          {t("verified")}
        </label>
      </div>
      <p className="text-xs text-muted-foreground">{t("verifiedHint")}</p>
      <DeleteConfirm armed={del.armed} onCancel={del.cancel} onConfirm={del.trigger} pending={del.pending} />
      {del.error && <Alert variant="danger">{del.error}</Alert>}
      <SaveBar pending={pending} saved={saved} error={error} onDelete={initial.id ? del.trigger : undefined} deletePending={del.pending} testId="component" />
    </form>
  );
}
