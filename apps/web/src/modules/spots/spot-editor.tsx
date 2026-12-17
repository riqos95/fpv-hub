"use client";

import { SPOT_ACCESS, SPOT_LIMITS, SPOT_TERRAINS, fieldErrors, imageExtension, isAcceptedPostImage, spotImagePath, spotSchema } from "@fpv/core";
import { SPOT_MEDIA_BUCKET } from "@fpv/db";
import { ImagePlus, Loader2, Save, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, fieldAria } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import { getBrowserClient } from "@/lib/supabase/client";
import { useMessage } from "@/modules/auth/form-parts";
import { compressPostImage } from "@/modules/community/media";
import { attachSpotMediaAction, deleteSpotAction, removeSpotMediaAction, saveSpotAction } from "./actions";

const LocationPicker = dynamic(() => import("./maps").then((m) => m.LocationPicker), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-lg border border-border bg-surface-2 sm:h-96" />,
});

export type SpotEditorInitial = {
  id: string | null;
  name: string;
  description: string;
  obstacles: string;
  terrain: string;
  access: string;
  hideExact: boolean;
  location: { lat: number; lng: number } | null;
  media: { id: string; url: string }[];
};

export function SpotEditor({ initial }: { initial: SpotEditorInitial }) {
  const t = useTranslations("spots.editor");
  const ts = useTranslations("spots");
  const msg = useMessage();
  const router = useRouter();
  const uid = useId();

  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [obstacles, setObstacles] = useState(initial.obstacles);
  const [terrain, setTerrain] = useState(initial.terrain);
  const [access, setAccess] = useState(initial.access);
  const [hideExact, setHideExact] = useState(initial.hideExact);
  const [location, setLocation] = useState(initial.location);
  const [existing, setExisting] = useState(initial.media);
  const [removed, setRemoved] = useState<string[]>([]);
  const [images, setImages] = useState<{ file: File; preview: string }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ done: number; total: number } | "delete" | null>(null);

  const freeSlots = SPOT_LIMITS.imagesMax - existing.length - images.length;

  function addImages(files: FileList | null) {
    const picked = Array.from(files ?? []).slice(0, Math.max(0, freeSlots));
    if (picked.some((f) => !isAcceptedPostImage(f.type))) return setErrors((e) => ({ ...e, images: "type" }));
    setErrors((e) => {
      const next = { ...e };
      delete next.images;
      return next;
    });
    setImages((prev) => [...prev, ...picked.map((file) => ({ file, preview: URL.createObjectURL(file) }))]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const input = { name, description, obstacles, terrain, access, hideExact, lat: location?.lat ?? "", lng: location?.lng ?? "" };
    const parsed = spotSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    const supabase = getBrowserClient();
    if (!supabase) return setFormError("auth.errors.notConfigured");
    setBusy({ done: 0, total: images.length });
    try {
      // Kompresja na urządzeniu: mniejsze pliki i usunięte metadane EXIF (także GPS, który zdradziłby dokładne miejsce).
      const prepared = [];
      for (const img of images) {
        const out = await compressPostImage(img.file).catch(() => null);
        if (!out) throw new Error("community.errors.imageDecode");
        prepared.push(out);
      }
      const saved = await saveSpotAction(input, initial.id);
      if (!saved.ok) {
        if (saved.fieldErrors) setErrors(saved.fieldErrors);
        throw new Error(saved.error ?? "");
      }
      const spotId = saved.spotId;
      if (removed.length) {
        const r = await removeSpotMediaAction(spotId, removed);
        if (!r.ok) throw new Error(r.error);
        setRemoved([]);
      }
      if (prepared.length) {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) throw new Error("auth.errors.sessionExpired");
        const { data: taken } = await supabase.from("spot_media").select("position").eq("spot_id", spotId);
        const used = new Set((taken ?? []).map((m) => m.position));
        const free = Array.from({ length: SPOT_LIMITS.imagesMax }, (_, i) => i).filter((i) => !used.has(i));
        const items = [];
        for (const [i, p] of prepared.entries()) {
          const position = free[i];
          if (position === undefined) break;
          const path = spotImagePath(auth.user.id, spotId, imageExtension(p.type) ?? "webp", crypto.randomUUID());
          const { error } = await supabase.storage
            .from(SPOT_MEDIA_BUCKET)
            .upload(path, p.blob, { contentType: p.type, upsert: false, cacheControl: "31536000" });
          if (error) throw new Error("community.errors.upload");
          items.push({ path, position, width: p.width, height: p.height });
          setBusy({ done: i + 1, total: prepared.length });
        }
        const attached = await attachSpotMediaAction(spotId, items);
        if (!attached.ok) throw new Error(attached.error);
      }
      images.forEach((img) => URL.revokeObjectURL(img.preview));
      setImages([]);
      router.push(`/spots/${spotId}`);
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error && err.message ? err.message : "community.errors.generic");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!initial.id || !window.confirm(t("deleteConfirm"))) return;
    setBusy("delete");
    const res = await deleteSpotAction(initial.id);
    if (!res.ok) {
      setFormError(res.error);
      setBusy(null);
      return;
    }
    router.push("/spots");
    router.refresh();
  }

  const err = (key: string) => (errors[key] ? msg(`validation.${errors[key]}`) : null);
  const id = (k: string) => `${uid}-${k}`;
  const locationError = err("lat") ?? err("lng");

  return (
    <form onSubmit={submit} className="space-y-5" data-testid="spot-editor" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>{t("basics")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field id={id("name")} label={t("name")} error={err("name")}>
            <Input {...fieldAria(id("name"), err("name"))} value={name} onChange={(e) => setName(e.target.value)} maxLength={SPOT_LIMITS.nameMax} placeholder={t("namePlaceholder")} required />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={id("terrain")} label={t("terrain")} error={err("terrain")}>
              <Select {...fieldAria(id("terrain"), err("terrain"))} value={terrain} onChange={(e) => setTerrain(e.target.value)}>
                {SPOT_TERRAINS.map((v) => (
                  <option key={v} value={v}>
                    {ts(`terrain.${v}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id={id("access")} label={t("access")} hint={t("accessHint")} error={err("access")}>
              <Select {...fieldAria(id("access"), err("access"), true)} value={access} onChange={(e) => setAccess(e.target.value)}>
                {SPOT_ACCESS.map((v) => (
                  <option key={v} value={v}>
                    {ts(`access.${v}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field id={id("obstacles")} label={t("obstacles")} hint={t("obstaclesHint")} error={err("obstacles")}>
            <Textarea {...fieldAria(id("obstacles"), err("obstacles"), true)} value={obstacles} onChange={(e) => setObstacles(e.target.value)} maxLength={SPOT_LIMITS.obstaclesMax} rows={2} />
          </Field>
          <Field id={id("description")} label={t("description")} error={err("description")}>
            <Textarea {...fieldAria(id("description"), err("description"))} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={SPOT_LIMITS.descriptionMax} rows={5} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("location")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-start gap-3 rounded-md border border-border bg-surface-2/50 p-3 text-sm">
            <input type="checkbox" checked={hideExact} onChange={(e) => setHideExact(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-accent)]" data-testid="spot-hide-exact" />
            <span>
              <span className="font-medium">{t("hideExact")}</span>
              <span className="block text-xs text-muted-foreground">{t("hideExactHint")}</span>
            </span>
          </label>
          <LocationPicker value={location} onChange={setLocation} hideExact={hideExact} error={locationError} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-col items-start gap-1">
          <CardTitle>{t("photos")}</CardTitle>
          <p className="text-sm text-muted-foreground">{t("photosHint", { max: SPOT_LIMITS.imagesMax })}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {(existing.length > 0 || images.length > 0) && (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {existing.map((m) => (
                <Tile key={m.id} src={m.url} label={t("removePhoto")} onRemove={() => {
                  setExisting((prev) => prev.filter((x) => x.id !== m.id));
                  setRemoved((prev) => [...prev, m.id]);
                }} />
              ))}
              {images.map((img, i) => (
                <Tile key={img.preview} src={img.preview} label={t("removePhoto")} onRemove={() => {
                  URL.revokeObjectURL(img.preview);
                  setImages((prev) => prev.filter((_, idx) => idx !== i));
                }} />
              ))}
            </ul>
          )}
          {freeSlots > 0 && (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border px-3 py-2 text-sm hover:bg-surface-2">
              <ImagePlus className="size-4" aria-hidden />
              {t("addPhotos")}
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => { addImages(e.target.files); e.target.value = ""; }} data-testid="spot-images" />
            </label>
          )}
          {errors.images && <p role="alert" className="text-xs text-danger">{t("photoType")}</p>}
        </CardContent>
      </Card>

      <Alert variant="warning">{ts("disclaimer.short")}</Alert>
      {formError && <Alert variant="danger">{msg(formError)}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!!busy} data-testid="spot-save">
          {busy && busy !== "delete" ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
          {busy && busy !== "delete" ? (busy.total > 0 && busy.done > 0 ? t("uploading", { done: busy.done, total: busy.total }) : t("saving")) : t("save")}
        </Button>
        <Button asChild variant="ghost">
          <Link href={initial.id ? `/spots/${initial.id}` : "/spots"}>{t("cancel")}</Link>
        </Button>
        {initial.id && (
          <Button type="button" variant="ghost" className="ml-auto text-danger" onClick={remove} disabled={!!busy} data-testid="spot-delete">
            <Trash2 aria-hidden />
            {t("delete")}
          </Button>
        )}
      </div>
    </form>
  );
}

function Tile({ src, label, onRemove }: { src: string; label: string; onRemove: () => void }) {
  return (
    <li className="relative aspect-square overflow-hidden rounded-md border border-border bg-surface-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- podgląd lokalny / Storage */}
      <img src={src} alt="" className="size-full object-cover" />
      <button type="button" onClick={onRemove} className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-background/80 hover:bg-background" aria-label={label}>
        <X className="size-4" aria-hidden />
      </button>
    </li>
  );
}
