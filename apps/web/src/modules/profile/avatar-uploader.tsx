"use client";

import { AVATAR_LIMITS, avatarObjectPath, imageExtension, isAcceptedImageType } from "@fpv/core";
import { AVATAR_BUCKET } from "@fpv/db";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getBrowserClient } from "@/lib/supabase/client";
import { setAvatarAction } from "./actions";
import { compressAvatar } from "./image";

export function AvatarUploader({ userId, name, src }: { userId: string; name: string; src: string | null }) {
  const t = useTranslations();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();

  async function onFile(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!isAcceptedImageType(file.type)) return setError(t("profile.errors.avatarType"));
    if (file.size > AVATAR_LIMITS.maxInputBytes) return setError(t("profile.errors.avatarTooLarge"));
    const supabase = getBrowserClient();
    if (!supabase) return setError(t("auth.errors.notConfigured"));

    setBusy(true);
    try {
      const { blob, type } = await compressAvatar(file);
      if (blob.size > AVATAR_LIMITS.maxUploadBytes) throw new Error("size");
      const path = avatarObjectPath(userId, Date.now(), imageExtension(type) ?? "webp");
      const { error: upErr } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(path, blob, { contentType: type, cacheControl: "31536000", upsert: false });
      if (upErr) throw upErr;
      const res = await setAvatarAction(path);
      if (!res.ok) {
        await supabase.storage.from(AVATAR_BUCKET).remove([path]);
        throw new Error(res.error);
      }
      startTransition(() => router.refresh());
    } catch {
      setError(t("profile.errors.avatarUpload"));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function onRemove() {
    setError(null);
    setBusy(true);
    const res = await setAvatarAction(null);
    setBusy(false);
    if (!res.ok) return setError(t("profile.errors.saveFailed"));
    startTransition(() => router.refresh());
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar src={src} name={name} className="size-20 text-2xl" />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Camera aria-hidden />}
            {t("profile.avatar.change")}
          </Button>
          {src && (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onRemove}>
              <Trash2 aria-hidden />
              {t("profile.avatar.remove")}
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t("profile.avatar.hint")}</p>
        <input
          ref={inputRef}
          type="file"
          accept={AVATAR_LIMITS.acceptedInputTypes.join(",")}
          className="sr-only"
          aria-label={t("profile.avatar.change")}
          data-testid="avatar-input"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </div>
      {error && (
        <Alert variant="danger" className="w-full">
          {error}
        </Alert>
      )}
    </div>
  );
}
