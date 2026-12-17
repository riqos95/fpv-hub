"use client";

import { isAcceptedImageType } from "@fpv/core";
import { ImagePlus, Loader2, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { useMessage } from "@/modules/auth/form-parts";
import { setComponentImageAction } from "./actions";
import { uploadComponentPhoto } from "./photo-upload";
import { PartThumb, type ThumbPart } from "./part-thumb";

const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

export type PhotoChoice = { file: File | null; own: boolean };

/** Wybór własnego zdjęcia części z podglądem i oświadczeniem, że zdjęcie jest własne. */
export function PhotoPicker({ value, onChange, error }: { value: PhotoChoice; onChange: (v: PhotoChoice) => void; error?: string | null }) {
  const t = useTranslations("catalog.photo");
  const id = useId();
  const [preview, setPreview] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  // Podgląd tworzony przy wyborze pliku; poprzedni adres blob: zwalniany przy zmianie i odmontowaniu.
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  return (
    <fieldset className="space-y-3 rounded-md border border-border p-4" data-testid="photo-picker">
      <legend className="px-1 text-sm font-medium">{t("label")}</legend>
      <p className="text-xs text-muted-foreground">{t("hint")}</p>
      <div className="flex flex-wrap items-center gap-3">
        {value.file && preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- podgląd lokalnego pliku (blob:)
          <img src={preview} alt="" className="size-20 rounded-lg object-cover" />
        ) : null}
        <label htmlFor={id} className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-surface-2">
          <ImagePlus className="size-4" aria-hidden />
          {value.file ? t("change") : t("choose")}
        </label>
        <input
          id={id}
          type="file"
          accept="image/*"
          className="sr-only"
          data-testid="photo-input"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            e.target.value = "";
            setFileError(null);
            if (!f) return;
            if (!isAcceptedImageType(f.type) || f.size > MAX_SOURCE_BYTES) return setFileError(t("badFile"));
            setPreview(URL.createObjectURL(f));
            onChange({ ...value, file: f });
          }}
        />
        {value.file && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ file: null, own: false })}>
            <X aria-hidden />
            {t("remove")}
          </Button>
        )}
      </div>
      {value.file && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-accent)]" checked={value.own} onChange={(e) => onChange({ ...value, own: e.target.checked })} data-testid="photo-own" />
          {t("own")}
        </label>
      )}
      {(fileError || error) && <p className="text-xs text-danger">{fileError ?? error}</p>}
    </fieldset>
  );
}

/** Zdjęcie istniejącej części (panel ownera): podgląd, wgranie nowego, usunięcie. */
export function PhotoManager({ componentId, part }: { componentId: string; part: ThumbPart }) {
  const t = useTranslations("catalog.photo");
  const msg = useMessage();
  const router = useRouter();
  const [choice, setChoice] = useState<PhotoChoice>({ file: null, own: false });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const hasPhoto = !!part.image_path;

  return (
    <div className="space-y-3" data-testid="photo-manager">
      <div className="max-w-xs">
        <PartThumb part={part} size="hero" />
      </div>
      <PhotoPicker value={choice} onChange={setChoice} />
      {error && <Alert variant="danger">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={pending || !choice.file || !choice.own}
          onClick={() =>
            start(async () => {
              setError(null);
              const err = await uploadComponentPhoto(componentId, choice.file!);
              if (err) return setError(msg(err));
              setChoice({ file: null, own: false });
              router.refresh();
            })
          }
          data-testid="photo-save"
        >
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <ImagePlus aria-hidden />}
          {t("save")}
        </Button>
        {hasPhoto && (
          <Button
            type="button"
            variant="ghost"
            className="text-danger hover:text-danger"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const res = await setComponentImageAction(componentId, null, null);
                if (!res.ok) return setError(msg(res.error));
                router.refresh();
              })
            }
            data-testid="photo-delete"
          >
            <Trash2 aria-hidden />
            {t("delete")}
          </Button>
        )}
      </div>
    </div>
  );
}
