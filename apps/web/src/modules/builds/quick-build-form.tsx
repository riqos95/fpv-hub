"use client";

import { BUILD_LIMITS, buildSchema, DRONE_CATEGORIES, fieldErrors, imageExtension, POST_MEDIA_LIMITS, validatePostFiles, VIDEO_SYSTEMS } from "@fpv/core";
import { BUILD_MEDIA_BUCKET } from "@fpv/db";
import { Camera, Loader2, Plane, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, fieldAria } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Link, useRouter } from "@/i18n/navigation";
import { getBrowserClient } from "@/lib/supabase/client";
import { useMessage } from "@/modules/auth/form-parts";
import { compressPostImage, uploadImageWithThumb } from "@/modules/community/media";
import { attachBuildMediaAction, saveBuildAction } from "./actions";

/**
 * Szybkie dodanie drona: nazwa i rozmiar, reszta opcjonalna. Zapisuje zwykły, opublikowany build.
 * Pola, o które nie pytamy, dostają „other” (na stronie: „Inne / nie podano”), a nie zgadnięte wartości.
 */
export function QuickBuildForm() {
  const t = useTranslations("builds.quick");
  const tAll = useTranslations();
  const msg = useMessage();
  const router = useRouter();
  const uid = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  // Build zapisany, ale zdjęcie nie doszło: ponowna próba aktualizuje go zamiast tworzyć drugi.
  const savedId = useRef<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [video, setVideo] = useState("other");
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const preview = photo?.preview;
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function pick(list: FileList | null) {
    const file = list?.[0];
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    const problem = validatePostFiles([file]) ?? (file.type.startsWith("image/") ? null : "media.type");
    setErrors((e) => ({ ...e, photo: problem ?? "" }));
    if (!problem) setPhoto({ file, preview: URL.createObjectURL(file) });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const input = {
      name,
      category,
      purpose: "other",
      videoSystem: video,
      controlSystem: "other",
      weightG: "",
      description: "",
      publish: true,
      parts: [],
    };
    const parsed = buildSchema.safeParse(input);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    const supabase = getBrowserClient();
    if (!supabase) return setFormError("auth.errors.notConfigured");
    setBusy(true);
    try {
      const image = photo ? await compressPostImage(photo.file, { thumbnail: true }).catch(() => null) : null;
      if (photo && !image) throw new Error("community.errors.imageDecode");
      const saved = await saveBuildAction(input, savedId.current);
      if (!saved.ok) {
        if (saved.fieldErrors) setErrors(saved.fieldErrors);
        throw new Error(saved.error ?? "");
      }
      savedId.current = saved.buildId;
      if (image) {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) throw new Error("auth.errors.sessionExpired");
        const path = `${auth.user.id}/${saved.buildId}/${Date.now()}-0.${imageExtension(image.type) ?? "webp"}`;
        const uploaded = await uploadImageWithThumb(supabase, BUILD_MEDIA_BUCKET, path, image);
        const attached = await attachBuildMediaAction(saved.buildId, [{ ...uploaded, position: 0, width: image.width, height: image.height }]);
        if (!attached.ok) throw new Error(attached.error);
      }
      router.push(`/builds/${saved.buildId}`);
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error && err.message ? err.message : "community.errors.generic");
      setBusy(false);
    }
  }

  const err = (k: string) => (errors[k] ? msg(`validation.${errors[k]}`) : null);
  const id = (k: string) => `${uid}-${k}`;

  return (
    <Card>
      <CardContent className="pt-5">
        <form onSubmit={submit} className="space-y-4" data-testid="quick-build" noValidate>
          <Field id={id("name")} label={t("name")} error={err("name")}>
            <Input
              {...fieldAria(id("name"), err("name"))}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={BUILD_LIMITS.nameMax}
              placeholder={t("namePlaceholder")}
              required
            />
          </Field>
          <Field id={id("category")} label={t("size")} error={err("category")}>
            <Select {...fieldAria(id("category"), err("category"))} value={category} onChange={(e) => setCategory(e.target.value)} required>
              <option value="" disabled>
                {t("sizePlaceholder")}
              </option>
              {DRONE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {tAll(`domain.droneCategory.${c}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field id={id("video")} label={t("video")}>
            <Select {...fieldAria(id("video"))} value={video} onChange={(e) => setVideo(e.target.value)}>
              <option value="other">{t("videoUnknown")}</option>
              {VIDEO_SYSTEMS.filter((v) => v !== "other").map((v) => (
                <option key={v} value={v}>
                  {tAll(`domain.video.${v}`)}
                </option>
              ))}
            </Select>
          </Field>

          <div className="space-y-2">
            <input
              ref={fileRef}
              id={id("photo")}
              type="file"
              accept={POST_MEDIA_LIMITS.imageAcceptedTypes.join(",")}
              className="sr-only"
              onChange={(e) => pick(e.target.files)}
              data-testid="quick-photo"
            />
            {photo ? (
              <div className="relative overflow-hidden rounded-md border border-border">
                {/* eslint-disable-next-line @next/next/no-img-element -- lokalny podgląd (object URL) */}
                <img src={photo.preview} alt="" className="max-h-64 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setPhoto(null)}
                  className="absolute top-2 right-2 rounded-full bg-black/70 p-1.5 text-white"
                  aria-label={t("removePhoto")}
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            ) : (
              <Button asChild variant="secondary">
                <label htmlFor={id("photo")} className="cursor-pointer">
                  <Camera aria-hidden />
                  {t("addPhoto")}
                </label>
              </Button>
            )}
            {err("photo") && <p className="text-sm text-danger">{err("photo")}</p>}
          </div>

          {formError && <Alert variant="danger">{msg(formError)}</Alert>}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Plane aria-hidden />}
              {busy ? t("saving") : t("submit")}
            </Button>
            <Button asChild variant="ghost">
              <Link href="/">{t("skip")}</Link>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("hint")}</p>
        </form>
      </CardContent>
    </Card>
  );
}
