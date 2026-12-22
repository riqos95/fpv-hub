"use client";

import {
  COMMUNITY_LIMITS,
  POST_MEDIA_LIMITS,
  USER_POST_CATEGORIES,
  fieldErrors,
  imageExtension,
  isAcceptedPostImage,
  postCreateSchema,
  postMediaPath,
  thumbnailPath,
  validatePostFiles,
} from "@fpv/core";
import { POST_MEDIA_BUCKET } from "@fpv/db";
import { Film, ImagePlus, Loader2, Send, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, fieldAria } from "@/components/ui/field";
import { Select } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { loadBrowserClient } from "@/lib/supabase/lazy";
import { useMessage } from "@/modules/auth/form-parts";
import { createPostAction, deletePostAction, publishPostAction } from "./actions";
import { MentionTextarea } from "./mention-textarea";
import { compressPostImage, type EncodedImage, uploadImageWithThumb } from "./media";

type Picked = { file: File; preview: string; kind: "image" | "video" };

export function PostComposer() {
  const t = useTranslations("community");
  const msg = useMessage();
  const router = useRouter();
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<string>("discussion");
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<Picked[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState<null | { done: number; total: number; compress?: number }>(null);

  // Zwolnienie podglądów (object URL) przy odmontowaniu.
  const filesRef = useRef(files);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  useEffect(() => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.preview)), []);

  const accept = useMemo(
    () => [...POST_MEDIA_LIMITS.imageAcceptedTypes, ...POST_MEDIA_LIMITS.videoAcceptedTypes].join(","),
    [],
  );

  function onPick(list: FileList | null) {
    // FileList jest „żywa”: wyczyszczenie pola poniżej opróżnia ją, więc najpierw kopia.
    const picked = list ? Array.from(list) : [];
    if (fileRef.current) fileRef.current.value = "";
    if (!picked.length) return;
    const problem = validatePostFiles([...files.map((f) => f.file), ...picked]);
    if (problem) {
      setErrors((e) => ({ ...e, media: problem }));
      return;
    }
    setErrors((e) => {
      const next = { ...e };
      delete next.media;
      return next;
    });
    setFiles((prev) => [
      ...prev,
      ...picked.map((file) => ({
        file,
        preview: URL.createObjectURL(file),
        kind: isAcceptedPostImage(file.type) ? ("image" as const) : ("video" as const),
      })),
    ]);
  }

  function removeFile(i: number) {
    const f = files[i];
    if (f) URL.revokeObjectURL(f.preview);
    setFiles((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSuccess(false);
    const parsed = postCreateSchema.safeParse({ category, body });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    const supabase = await loadBrowserClient();
    if (!supabase) return setFormError("auth.errors.notConfigured");

    setBusy({ done: 0, total: files.length });
    let postId: string | null = null;
    try {
      // 1. Przygotowanie plików na urządzeniu (kompresja zdjęć; film: sprawdzenie długości i zmniejszenie).
      const prepared: {
        blob: Blob;
        kind: "image" | "video";
        ext: string;
        type: string;
        width: number | null;
        height: number | null;
        image?: Awaited<ReturnType<typeof compressPostImage>>;
        poster?: EncodedImage | null;
      }[] = [];
      for (const f of files) {
        if (f.kind === "image") {
          const img = await compressPostImage(f.file, { thumbnail: true }).catch(() => null);
          if (!img) throw new Error("community.errors.imageDecode");
          prepared.push({ blob: img.blob, kind: "image", ext: imageExtension(img.type) ?? "webp", type: img.type, width: img.width, height: img.height, image: img });
        } else {
          setBusy({ done: 0, total: files.length, compress: 0 });
          const { prepareVideo } = await import("./video-compress");
          const video = await prepareVideo(f.file, (p) =>
            setBusy({ done: 0, total: files.length, compress: Math.round(p * 100) }),
          );
          setBusy({ done: 0, total: files.length });
          prepared.push({
            blob: video.blob,
            kind: "video",
            ext: video.ext,
            type: video.type,
            width: video.width || null,
            height: video.height || null,
            poster: video.poster,
          });
        }
      }

      // 2. Post (szkic, jeśli są pliki).
      const created = await createPostAction({ category, body, withMedia: prepared.length > 0 });
      if (!created.ok) {
        if (created.fieldErrors) setErrors(created.fieldErrors);
        throw new Error(created.error ?? "");
      }
      postId = created.postId;

      // 3. Wysyłka plików do folderu szkicu i publikacja.
      if (prepared.length) {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) throw new Error("auth.errors.sessionExpired");
        const items = [];
        for (const [i, p] of prepared.entries()) {
          const path = postMediaPath(auth.user.id, postId, i, p.ext);
          let thumbPath: string | null = null;
          if (p.image) {
            thumbPath = (await uploadImageWithThumb(supabase, POST_MEDIA_BUCKET, path, p.image)).thumb_path;
          } else {
            const { error } = await supabase.storage
              .from(POST_MEDIA_BUCKET)
              .upload(path, p.blob, { contentType: p.type, upsert: false, cacheControl: "31536000" });
            if (error) throw new Error("community.errors.upload");
            // Miniaturka filmu (klatka): opcjonalna — błąd wysyłki nie blokuje posta.
            if (p.poster) {
              const posterPath = thumbnailPath(path, imageExtension(p.poster.type) ?? "webp");
              const res = await supabase.storage
                .from(POST_MEDIA_BUCKET)
                .upload(posterPath, p.poster.blob, { contentType: p.poster.type, upsert: false, cacheControl: "31536000" });
              if (!res.error) thumbPath = posterPath;
            }
          }
          items.push({ kind: p.kind, path, thumb_path: thumbPath, position: i, width: p.width, height: p.height });
          setBusy({ done: i + 1, total: prepared.length });
        }
        const published = await publishPostAction(postId, items);
        if (!published.ok) throw new Error(published.error);
      }

      setBody("");
      files.forEach((f) => URL.revokeObjectURL(f.preview));
      setFiles([]);
      setSuccess(true);
      router.refresh();
    } catch (err) {
      // Nieudana publikacja: usuwamy szkic i wysłane pliki.
      if (postId) await deletePostAction(postId).catch(() => undefined);
      const key = err instanceof Error && err.message ? err.message : "community.errors.generic";
      setFormError(key);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardContent className="pt-5">
        <form onSubmit={submit} className="space-y-3" data-testid="post-composer" noValidate>
          <h2 className="sr-only">{t("composer.title")}</h2>
          <Field
            id={`${inputId}-body`}
            label={<span className="sr-only">{t("composer.body")}</span>}
            error={errors.body ? msg(`validation.${errors.body}`) : null}
          >
            <MentionTextarea
              {...fieldAria(`${inputId}-body`, errors.body)}
              value={body}
              onValueChange={setBody}
              placeholder={t("composer.placeholder")}
              maxLength={COMMUNITY_LIMITS.postBodyMax}
              rows={3}
            />
          </Field>
          {files.length > 0 && (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {files.map((f, i) => (
                <li key={f.preview} className="relative aspect-square overflow-hidden rounded-md border border-border bg-surface-2">
                  {f.kind === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f.preview} alt="" className="size-full object-cover" />
                  ) : (
                    <div className="grid size-full place-items-center text-muted-foreground">
                      <Film className="size-8" aria-hidden />
                      <span className="sr-only">{f.file.name}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => removeFile(i)}
                    className="absolute top-1 right-1 rounded-full bg-black/70 p-1 text-white"
                    aria-label={t("composer.removeFile")}
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {errors.media && <p className="text-sm text-danger">{msg(`validation.${errors.media}`)}</p>}
          {formError && <Alert variant="danger">{msg(formError)}</Alert>}
          {success && <Alert variant="success">{t("composer.published")}</Alert>}
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`${inputId}-cat`} className="sr-only">
              {t("composer.category")}
            </label>
            <Select id={`${inputId}-cat`} value={category} onChange={(e) => setCategory(e.target.value)} className="w-auto">
              {USER_POST_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`categories.${c}`)}
                </option>
              ))}
            </Select>
            <input
              ref={fileRef}
              id={`${inputId}-files`}
              type="file"
              multiple
              accept={accept}
              className="sr-only"
              onChange={(e) => onPick(e.target.files)}
              data-testid="post-media-input"
            />
            <Button asChild variant="secondary">
              <label htmlFor={`${inputId}-files`} className="cursor-pointer">
                <ImagePlus aria-hidden />
                {t("composer.addMedia")}
              </label>
            </Button>
            <span className="ml-auto text-xs text-muted-foreground tabular-nums">
              {t("composer.counter", { count: body.length, max: COMMUNITY_LIMITS.postBodyMax })}
            </span>
            <Button type="submit" disabled={!!busy}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
              {busy && busy.compress !== undefined
                ? t("composer.compressing", { percent: busy.compress })
                : busy && busy.total > 0
                  ? t("composer.uploading", { done: busy.done, total: busy.total })
                  : busy
                    ? t("composer.submitting")
                    : t("composer.submit")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("mention.hint")}</p>
          <p className="text-xs text-muted-foreground">{t("composer.mediaHint")}</p>
        </form>
      </CardContent>
    </Card>
  );
}
