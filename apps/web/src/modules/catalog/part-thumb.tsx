import { partKeySpec } from "@fpv/core";
import { publicStorageUrl } from "@fpv/db";
import { useLocale, useTranslations } from "next-intl";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { cn } from "@/lib/utils";
import { PartArt } from "./part-art";

export const COMPONENT_MEDIA_BUCKET = "component-media";

export type ThumbPart = {
  name: string;
  image_path?: string | null;
  image_thumb_path?: string | null;
  specs?: unknown;
  category?: { slug: string } | null;
};

/** Publiczny adres zdjęcia części (miniatura, gdy jest i `preferThumb`). */
export function partImageUrl(p: ThumbPart, preferThumb = true): string | null {
  const env = getSupabaseEnv();
  const path = (preferThumb && p.image_thumb_path) || p.image_path;
  return env && path ? publicStorageUrl(env.url, COMPONENT_MEDIA_BUCKET, path) : null;
}

/**
 * Miniatura części: własne zdjęcie (jeśli wgrane) albo ilustracja typu części z kluczowym parametrem.
 * `size`: sm — lista/podpowiedź, card — karta w katalogu, hero — strona części.
 */
export function PartThumb({ part, size = "card", className }: { part: ThumbPart; size?: "sm" | "card" | "hero"; className?: string }) {
  const t = useTranslations("catalog.thumb");
  const locale = useLocale();
  const url = partImageUrl(part, size !== "hero");
  const key = size === "sm" ? null : partKeySpec(part.category?.slug, part.specs, locale, { compass: t("compass"), analog: t("analog") });
  return (
    <div
      className={cn(
        "relative isolate shrink-0 overflow-hidden bg-gradient-to-br from-surface-2 to-accent-soft/60 text-foreground/70",
        size === "sm" && "size-11 rounded-lg",
        size === "card" && "aspect-[4/3] w-full rounded-lg",
        size === "hero" && "aspect-[4/3] w-full rounded-xl",
        className,
      )}
      data-testid="part-thumb"
      data-has-photo={url ? "1" : undefined}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- publiczny plik ze Storage, miniatura już zmniejszona
        <img src={url} alt={t("photoAlt", { name: part.name })} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
      ) : (
        <PartArt slug={part.category?.slug} className={cn("absolute inset-0 m-auto", size === "sm" ? "size-9" : "h-[72%] w-[72%]")} />
      )}
      {key && (
        <span
          className={cn(
            "absolute bottom-2 left-2 max-w-[calc(100%-1rem)] truncate rounded-md bg-background/85 px-2 py-0.5 font-semibold text-foreground shadow-sm backdrop-blur",
            size === "hero" ? "text-sm" : "text-xs",
          )}
          data-testid="part-key-spec"
        >
          {key}
        </span>
      )}
    </div>
  );
}
