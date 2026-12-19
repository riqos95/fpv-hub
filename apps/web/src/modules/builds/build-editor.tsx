"use client";

import {
  BUILD_LIMITS,
  BUILD_PURPOSES,
  BUILD_SLOTS,
  type BuildSlot,
  CONTROL_LINKS,
  DRONE_CATEGORIES,
  POST_MEDIA_LIMITS,
  SLOT_CATEGORY,
  VIDEO_SYSTEMS,
  buildSchema,
  estimateBuildCost,
  fieldErrors,
  imageExtension,
  isAcceptedPostImage,
} from "@fpv/core";
import { BUILD_MEDIA_BUCKET } from "@fpv/db";
import { ImagePlus, Loader2, Plus, Save, Trash2, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, fieldAria } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import { getBrowserClient } from "@/lib/supabase/client";
import { useMessage } from "@/modules/auth/form-parts";
import { PartThumb } from "@/modules/catalog/part-thumb";
import { compressPostImage, uploadImageWithThumb } from "@/modules/community/media";
import { type PickerItem, attachBuildMediaAction, removeBuildMediaAction, saveBuildAction, searchComponentsAction } from "./actions";
import { DemoBadge } from "./ui";
import { type EditorInitial, type EditorPart, emptyPart } from "./editor-model";
import { formatPln } from "./format";

type NewImage = { file: File; preview: string };

export function BuildEditor({ initial }: { initial: EditorInitial }) {
  const t = useTranslations("builds.editor");
  const tAll = useTranslations();
  const msg = useMessage();
  const locale = useLocale();
  const router = useRouter();
  const uid = useId();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(initial.name);
  const [category, setCategory] = useState(initial.category);
  const [purpose, setPurpose] = useState(initial.purpose);
  const [videoSystem, setVideoSystem] = useState(initial.videoSystem);
  const [controlSystem, setControlSystem] = useState(initial.controlSystem);
  const [weightG, setWeightG] = useState(initial.weightG);
  const [description, setDescription] = useState(initial.description);
  const [publish, setPublish] = useState(initial.published);
  const [parts, setParts] = useState<EditorPart[]>(initial.parts);
  const [existing, setExisting] = useState(initial.media);
  const [removed, setRemoved] = useState<string[]>([]);
  const [images, setImages] = useState<NewImage[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | { done: number; total: number }>(null);

  const imagesRef = useRef(images);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);
  useEffect(() => () => imagesRef.current.forEach((i) => URL.revokeObjectURL(i.preview)), []);

  const estimate = estimateBuildCost(
    parts.map((p) => ({
      quantity: Number(p.quantity) || 1,
      pricePln: p.price.trim() ? Number(p.price.replace(",", ".")) || null : null,
      catalogPricePln: p.component?.pricePln ?? null,
    })),
  );
  const estimateText = estimate.total !== null ? formatPln(estimate.total, locale) : null;
  const imageCount = existing.length + images.length;

  function updatePart(key: string, patch: Partial<EditorPart>) {
    setParts((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  }

  function addPart() {
    // Proponujemy pierwsze nieużyte miejsce (rama, FC, ESC…), potem „inne”.
    const used = new Set(parts.map((p) => p.slot));
    const slot = BUILD_SLOTS.find((s) => !used.has(s)) ?? "other";
    setParts((prev) => [...prev, emptyPart(slot)]);
  }

  function onPick(list: FileList | null) {
    const picked = list ? Array.from(list) : [];
    if (fileRef.current) fileRef.current.value = "";
    if (!picked.length) return;
    if (imageCount + picked.length > BUILD_LIMITS.imagesMax) {
      setErrors((e) => ({ ...e, images: "tooMany" }));
      return;
    }
    if (picked.some((f) => !isAcceptedPostImage(f.type) || f.size > POST_MEDIA_LIMITS.imageMaxInputBytes)) {
      setErrors((e) => ({ ...e, images: "type" }));
      return;
    }
    setErrors((e) => {
      const next = { ...e };
      delete next.images;
      return next;
    });
    setImages((prev) => [...prev, ...picked.map((file) => ({ file, preview: URL.createObjectURL(file) }))]);
  }

  function removeNewImage(i: number) {
    const img = images[i];
    if (img) URL.revokeObjectURL(img.preview);
    setImages((prev) => prev.filter((_, idx) => idx !== i));
  }

  function removeExisting(id: string) {
    setExisting((prev) => prev.filter((m) => m.id !== id));
    setRemoved((prev) => [...prev, id]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const filled = parts.filter((p) => p.component || p.customName.trim() || p.price.trim() || p.notes.trim());
    const input = {
      name,
      category,
      purpose,
      videoSystem,
      controlSystem,
      weightG,
      description,
      publish,
      // Puste wiersze (bez części z bazy i bez nazwy) są pomijane: edytor podsuwa typowe miejsca.
      parts: filled.map((p) => ({
        slot: p.slot,
        componentId: p.component?.id ?? null,
        customName: p.component ? null : p.customName,
        manufacturer: p.component ? null : p.manufacturer,
        quantity: p.quantity,
        pricePln: p.price,
        notes: p.notes,
      })),
    };
    const parsed = buildSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    const supabase = getBrowserClient();
    if (!supabase) return setFormError("auth.errors.notConfigured");

    setBusy({ done: 0, total: images.length });
    try {
      // 1. Kompresja zdjęć na urządzeniu (przed zapisem, żeby błąd pliku nie zostawił połowicznych zmian).
      const prepared = [];
      for (const img of images) {
        const out = await compressPostImage(img.file, { thumbnail: true }).catch(() => null);
        if (!out) throw new Error("community.errors.imageDecode");
        prepared.push(out);
      }

      // 2. Build i części.
      const saved = await saveBuildAction(input, initial.id);
      if (!saved.ok) {
        if (saved.fieldErrors) setErrors(saved.fieldErrors);
        throw new Error(saved.error ?? "");
      }
      const buildId = saved.buildId;

      // 3. Usunięte zdjęcia, potem nowe w wolnych pozycjach.
      if (removed.length) {
        const r = await removeBuildMediaAction(buildId, removed);
        if (!r.ok) throw new Error(r.error);
        setRemoved([]);
      }
      if (prepared.length) {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) throw new Error("auth.errors.sessionExpired");
        const { data: taken } = await supabase.from("build_media").select("position").eq("build_id", buildId);
        const usedPositions = new Set((taken ?? []).map((m) => m.position));
        const free = Array.from({ length: BUILD_LIMITS.imagesMax }, (_, i) => i).filter((i) => !usedPositions.has(i));
        const items = [];
        for (const [i, p] of prepared.entries()) {
          const position = free[i];
          if (position === undefined) break;
          const path = `${auth.user.id}/${buildId}/${Date.now()}-${i}.${imageExtension(p.type) ?? "webp"}`;
          const uploaded = await uploadImageWithThumb(supabase, BUILD_MEDIA_BUCKET, path, p);
          items.push({ ...uploaded, position, width: p.width, height: p.height });
          setBusy({ done: i + 1, total: prepared.length });
        }
        const attached = await attachBuildMediaAction(buildId, items);
        if (!attached.ok) throw new Error(attached.error);
      }

      images.forEach((img) => URL.revokeObjectURL(img.preview));
      setImages([]);
      router.push(`/builds/${buildId}`);
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error && err.message ? err.message : "community.errors.generic");
    } finally {
      setBusy(null);
    }
  }

  const err = (key: string) => (errors[key] ? msg(`validation.${errors[key]}`) : null);
  const id = (k: string) => `${uid}-${k}`;
  // Błędy walidacji części odnoszą się do indeksów wśród wypełnionych wierszy.
  const filledKeys = parts.filter((p) => p.component || p.customName.trim() || p.price.trim() || p.notes.trim()).map((p) => p.key);
  const filledIndex = (key: string) => filledKeys.indexOf(key);

  return (
    <form onSubmit={submit} className="space-y-5" data-testid="build-editor" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>{t("basics")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field id={id("title")} label={t("name")} error={err("name")}>
            <Input
              {...fieldAria(id("title"), err("name"))}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={BUILD_LIMITS.nameMax}
              placeholder={t("namePlaceholder")}
              required
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={id("category")} label={t("category")} error={err("category")}>
              <Select {...fieldAria(id("category"), err("category"))} value={category} onChange={(e) => setCategory(e.target.value)}>
                {DRONE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {tAll(`domain.droneCategory.${c}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id={id("purpose")} label={t("purpose")} error={err("purpose")}>
              <Select {...fieldAria(id("purpose"), err("purpose"))} value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                {BUILD_PURPOSES.map((c) => (
                  <option key={c} value={c}>
                    {tAll(`domain.purpose.${c}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id={id("video")} label={t("video")} error={err("videoSystem")}>
              <Select {...fieldAria(id("video"), err("videoSystem"))} value={videoSystem} onChange={(e) => setVideoSystem(e.target.value)}>
                {VIDEO_SYSTEMS.map((c) => (
                  <option key={c} value={c}>
                    {tAll(`domain.video.${c}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id={id("control")} label={t("control")} error={err("controlSystem")}>
              <Select
                {...fieldAria(id("control"), err("controlSystem"))}
                value={controlSystem}
                onChange={(e) => setControlSystem(e.target.value)}
              >
                {CONTROL_LINKS.map((c) => (
                  <option key={c} value={c}>
                    {tAll(`domain.control.${c}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id={id("weight")} label={t("weight")} hint={t("weightHint")} error={err("weightG")}>
              <Input
                {...fieldAria(id("weight"), err("weightG"), true)}
                value={weightG}
                onChange={(e) => setWeightG(e.target.value)}
                inputMode="numeric"
              />
            </Field>
          </div>
          <Field
            id={id("description")}
            label={t("description")}
            hint={t("descriptionHint", { max: BUILD_LIMITS.descriptionMax })}
            error={err("description")}
          >
            <Textarea
              {...fieldAria(id("description"), err("description"), true)}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={BUILD_LIMITS.descriptionMax}
              rows={5}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-col items-start gap-1">
          <CardTitle>{t("parts")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("partsHint")}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {err("parts") && <p className="text-xs text-danger">{err("parts")}</p>}
          <ul className="space-y-3" data-testid="editor-parts">
            {parts.map((p) => (
              <PartRow
                key={p.key}
                part={p}
                index={filledIndex(p.key)}
                errors={errors}
                onChange={(patch) => updatePart(p.key, patch)}
                onRemove={() => setParts((prev) => prev.filter((x) => x.key !== p.key))}
              />
            ))}
          </ul>
          <Button type="button" variant="secondary" size="sm" onClick={addPart} disabled={parts.length >= BUILD_LIMITS.partsMax} data-testid="add-part">
            <Plus aria-hidden />
            {t("addPart")}
          </Button>
          <p className="text-sm font-medium" data-testid="editor-estimate">
            {estimateText ? t("estimate", { value: estimateText }) : t("estimateNone")}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-col items-start gap-1">
          <CardTitle>{t("images")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("imagesHint")}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {(existing.length > 0 || images.length > 0) && (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {existing.map((m) => (
                <ImageTile key={m.id} src={m.url} label={t("removeImage")} onRemove={() => removeExisting(m.id)} />
              ))}
              {images.map((img, i) => (
                <ImageTile key={img.preview} src={img.preview} label={t("removeImage")} onRemove={() => removeNewImage(i)} />
              ))}
            </ul>
          )}
          {errors.images && (
            <p className="text-xs text-danger" role="alert">
              {errors.images === "tooMany" ? t("tooManyImages", { max: BUILD_LIMITS.imagesMax }) : tAll("community.errors.imageDecode")}
            </p>
          )}
          <input
            ref={fileRef}
            type="file"
            accept={POST_MEDIA_LIMITS.imageAcceptedTypes.join(",")}
            multiple
            className="sr-only"
            id={id("images")}
            data-testid="build-images-input"
            onChange={(e) => onPick(e.target.files)}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => fileRef.current?.click()}
            disabled={imageCount >= BUILD_LIMITS.imagesMax}
          >
            <ImagePlus aria-hidden />
            {t("addImages")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 pt-5">
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={publish}
              onChange={(e) => setPublish(e.target.checked)}
              className="mt-0.5 size-4 accent-[var(--color-accent)]"
              data-testid="build-publish"
            />
            <span>
              <span className="font-medium">{t("publish")}</span>
              <span className="block text-xs text-muted-foreground">{t("publishHint")}</span>
            </span>
          </label>
          {formError && <Alert variant="danger">{msg(formError)}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!!busy} data-testid="build-save">
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
              {busy
                ? busy.total > 0 && busy.done > 0
                  ? t("uploading", { done: busy.done, total: busy.total })
                  : t("saving")
                : t("save")}
            </Button>
            <Button asChild variant="ghost">
              <Link href={initial.id ? `/builds/${initial.id}` : "/builds"}>{t("cancel")}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}

function ImageTile({ src, label, onRemove }: { src: string; label: string; onRemove: () => void }) {
  return (
    <li className="relative aspect-square overflow-hidden rounded-md border border-border bg-surface-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- podgląd lokalny / Storage */}
      <img src={src} alt="" className="size-full object-cover" />
      <button
        type="button"
        onClick={onRemove}
        className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-background/80 text-foreground hover:bg-background"
        aria-label={label}
      >
        <X className="size-4" aria-hidden />
      </button>
    </li>
  );
}

function PartRow({
  part,
  index,
  errors,
  onChange,
  onRemove,
}: {
  part: EditorPart;
  index: number;
  errors: Record<string, string>;
  onChange: (patch: Partial<EditorPart>) => void;
  onRemove: () => void;
}) {
  const t = useTranslations("builds.editor");
  const tAll = useTranslations();
  const msg = useMessage();
  const locale = useLocale();
  const uid = useId();
  const [results, setResults] = useState<PickerItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);
  const err = (k: string) => (errors[`parts.${index}.${k}`] ? msg(`validation.${errors[`parts.${index}.${k}`]}`) : null);

  // Podpowiedzi z bazy (z opóźnieniem, żeby nie odpytywać przy każdym znaku).
  const query = part.customName;
  useEffect(() => {
    if (part.component || !open || query.trim().length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      const items = await searchComponentsAction(query, SLOT_CATEGORY[part.slot]).catch(() => []);
      if (!cancelled) {
        setResults(items);
        setSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, part.slot, part.component, open]);

  const catalogPrice = part.component?.pricePln != null ? formatPln(part.component.pricePln, locale) : null;

  return (
    <li className="space-y-3 rounded-lg border border-border p-3" data-testid="editor-part">
      <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-slot`} className="text-xs font-medium text-muted-foreground">
            {t("slot")}
          </label>
          <Select
            id={`${uid}-slot`}
            value={part.slot}
            onChange={(e) => {
              setResults(null);
              onChange({ slot: e.target.value as BuildSlot });
            }}
          >
            {BUILD_SLOTS.map((s) => (
              <option key={s} value={s}>
                {tAll(`domain.slot.${s}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="relative space-y-1.5">
          <label htmlFor={`${uid}-part`} className="text-xs font-medium text-muted-foreground">
            {t("component")}
          </label>
          {part.component ? (
            <div className="flex min-h-10 items-center justify-between gap-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm" data-testid="part-selected">
              <span className="min-w-0">
                <span className="font-medium">{part.component.name}</span>
                <span className="ml-2 text-xs text-muted-foreground">
                  {part.component.manufacturer} · {t("fromCatalog")}
                </span>
                {part.component.isDemo && (
                  <span className="ml-2">
                    <DemoBadge label={tAll("catalog.demo")} />
                  </span>
                )}
              </span>
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ component: null })}>
                {t("clearComponent")}
              </Button>
            </div>
          ) : (
            <>
              <Input
                id={`${uid}-part`}
                value={part.customName}
                onChange={(e) => {
                  setOpen(true);
                  onChange({ customName: e.target.value });
                }}
                onFocus={() => setOpen(true)}
                onBlur={() => setTimeout(() => setOpen(false), 150)}
                placeholder={t("searchPlaceholder")}
                maxLength={BUILD_LIMITS.partNameMax}
                autoComplete="off"
                aria-invalid={err("customName") ? true : undefined}
                data-testid="part-search"
              />
              {open && query.trim().length >= 2 && (searching || results) && (
                <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-md border border-border bg-surface shadow-lg">
                  {searching && !results ? (
                    <p className="p-3 text-xs text-muted-foreground">{t("searching")}</p>
                  ) : results && results.length === 0 ? (
                    <p className="p-3 text-xs text-muted-foreground">{t("noResults")}</p>
                  ) : (
                    <ul role="listbox" aria-label={t("component")}>
                      {results?.map((r) => (
                        <li key={r.id} role="option" aria-selected={false}>
                          <button
                            type="button"
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-surface-2"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setOpen(false);
                              // Bez ceny katalogowej podpowiadamy cenę z innych buildów (można ją zmienić).
                              const suggested = r.pricePln === null && r.buildPricePln != null && !part.price.trim() ? String(r.buildPricePln) : null;
                              onChange({ component: r, customName: "", manufacturer: "", ...(suggested ? { price: suggested } : {}) });
                            }}
                            data-testid="picker-option"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <PartThumb part={r} size="sm" className="size-8 rounded-md" />
                              <span className="min-w-0 truncate">
                                {r.name}
                                <span className="ml-2 text-xs text-muted-foreground">{r.manufacturer}</span>
                              </span>
                            </span>
                            {r.pricePln !== null ? (
                              <span className="text-xs tabular-nums">{formatPln(r.pricePln, locale)}</span>
                            ) : r.buildPricePln != null ? (
                              <span className="text-xs tabular-nums text-muted-foreground">{t("pickerBuildPrice", { value: formatPln(r.buildPricePln, locale) ?? "" })}</span>
                            ) : null}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              {err("customName") && <p className="text-xs text-danger">{err("customName")}</p>}
              {part.customName.trim() && (
                <div className="space-y-1.5 pt-1">
                  <label htmlFor={`${uid}-maker`} className="text-xs font-medium text-muted-foreground">
                    {t("manufacturer")}
                  </label>
                  <Input
                    id={`${uid}-maker`}
                    value={part.manufacturer}
                    onChange={(e) => onChange({ manufacturer: e.target.value })}
                    placeholder={t("manufacturerPlaceholder")}
                    maxLength={BUILD_LIMITS.partManufacturerMax}
                    autoComplete="off"
                    aria-invalid={err("manufacturer") ? true : undefined}
                    data-testid="part-manufacturer"
                  />
                  {err("manufacturer") ? (
                    <p className="text-xs text-danger">{err("manufacturer")}</p>
                  ) : (
                    <p className="text-xs text-muted-foreground">{t("newPartHint")}</p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[6rem_9rem_minmax(0,1fr)_auto] sm:items-end">
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-qty`} className="text-xs font-medium text-muted-foreground">
            {t("quantity")}
          </label>
          <Input
            id={`${uid}-qty`}
            value={part.quantity}
            onChange={(e) => onChange({ quantity: e.target.value })}
            inputMode="numeric"
            aria-invalid={err("quantity") ? true : undefined}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-price`} className="text-xs font-medium text-muted-foreground">
            {t("price")}
          </label>
          <Input
            id={`${uid}-price`}
            value={part.price}
            onChange={(e) => onChange({ price: e.target.value })}
            inputMode="decimal"
            placeholder={catalogPrice ?? ""}
            aria-invalid={err("pricePln") ? true : undefined}
            data-testid="part-price"
          />
        </div>
        <div className="col-span-2 space-y-1.5 sm:col-span-1">
          <label htmlFor={`${uid}-notes`} className="text-xs font-medium text-muted-foreground">
            {t("notes")}
          </label>
          <Input id={`${uid}-notes`} value={part.notes} onChange={(e) => onChange({ notes: e.target.value })} maxLength={BUILD_LIMITS.partNotesMax} />
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label={t("removePart")} className="col-span-2 justify-self-end sm:col-span-1">
          <Trash2 aria-hidden />
        </Button>
      </div>
      {(err("quantity") || err("pricePln") || err("notes")) && (
        <p className="text-xs text-danger">{err("quantity") ?? err("pricePln") ?? err("notes")}</p>
      )}
      {catalogPrice && <p className="text-xs text-muted-foreground">{t("catalogPrice", { value: catalogPrice })}</p>}
    </li>
  );
}
