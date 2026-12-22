"use client";

import { imageSrcSet, REACTION_KINDS, type ReactionKind, tokenizeText } from "@fpv/core";
import { type MediaItem, postMediaUrl } from "@fpv/db";
import { Bookmark, BookmarkCheck, ChevronDown } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useMessage } from "@/modules/auth/form-parts";
import { type BookmarkKind, setBookmarkAction, setReactionAction } from "./actions";

export const REACTION_EMOJI: Record<ReactionKind, string> = { like: "👍", fire: "🔥", wow: "😮", helpful: "💡" };

/** Tekst użytkownika: zwykły tekst React (bez HTML) z bezpiecznymi linkami http(s) i oznaczeniami @nick. */
export function UserText({ text, mentions, className }: { text: string; mentions?: readonly string[]; className?: string }) {
  return (
    <p className={cn("whitespace-pre-line break-words", className)}>
      {tokenizeText(text, mentions).map((tok, i) =>
        tok.type === "link" ? (
          <a key={i} href={tok.href} target="_blank" rel="nofollow ugc noopener noreferrer" className="text-accent underline-offset-2 hover:underline">
            {tok.value}
          </a>
        ) : tok.type === "mention" ? (
          <Link key={i} href={`/u/${tok.username}`} className="font-medium text-accent hover:underline" data-testid="mention">
            {tok.value}
          </Link>
        ) : (
          <span key={i}>{tok.value}</span>
        ),
      )}
    </p>
  );
}

/** Względny czas liczony od chwili renderowania na serwerze (ten sam wynik po hydratacji). */
export function TimeAgo({ date, now }: { date: string; now: string }) {
  const format = useFormatter();
  const d = new Date(date);
  return (
    <time dateTime={date} title={format.dateTime(d, { dateStyle: "medium", timeStyle: "short" })}>
      {format.relativeTime(d, new Date(now))}
    </time>
  );
}

export function MediaGallery({ media, supabaseUrl, priority = false }: { media: MediaItem[]; supabaseUrl: string; priority?: boolean }) {
  const t = useTranslations("community");
  if (!media.length) return null;
  const images = media.filter((m) => m.kind === "image");
  const video = media.find((m) => m.kind === "video");
  return (
    <div className="space-y-2">
      {video && (
        <video
          // preload="none": film pobiera się dopiero po naciśnięciu odtwarzania. Przy "metadata" przeglądarki
          // pobierały cały plik przy każdym otwarciu strony i wyczerpały miesięczny transfer Supabase.
          src={postMediaUrl(supabaseUrl, video.path)}
          poster={video.thumb_path ? postMediaUrl(supabaseUrl, video.thumb_path) : undefined}
          controls
          playsInline
          preload="none"
          className="max-h-[70vh] w-full rounded-md border border-border bg-black"
          width={video.width ?? undefined}
          height={video.height ?? undefined}
        />
      )}
      {images.length > 0 && (
        <div className={cn("grid gap-2", images.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
          {images.map((m, i) => {
            const url = postMediaUrl(supabaseUrl, m.path);
            // Miniatura (640 px) w srcset: przeglądarka pobierze ją, gdy wystarczy do wyświetlanego rozmiaru.
            const srcSet = imageSrcSet({
              fullUrl: url,
              thumbUrl: m.thumb_path ? postMediaUrl(supabaseUrl, m.thumb_path) : null,
              width: m.width,
              height: m.height,
            });
            return (
              <a key={m.id} href={url} target="_blank" rel="noopener noreferrer" aria-label={t("openImage")} className="block overflow-hidden rounded-md border border-border bg-surface-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- pliki już zmniejszone na urządzeniu; bez optymalizacji Vercel (limity Hobby) */}
                <img
                  src={url}
                  srcSet={srcSet}
                  sizes={images.length === 1 ? "(min-width: 768px) 860px, 100vw" : "(min-width: 768px) 430px, 50vw"}
                  alt=""
                  loading={priority && i === 0 ? "eager" : "lazy"}
                  fetchPriority={priority && i === 0 ? "high" : undefined}
                  decoding="async"
                  width={m.width ?? undefined}
                  height={m.height ?? undefined}
                  className={cn("w-full object-cover", images.length === 1 ? "max-h-[70vh]" : "aspect-square")}
                />
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Reakcja: kliknięcie przełącza „Lubię”; strzałka otwiera wybór innych reakcji. */
export function ReactionButton({
  target,
  initial,
  count,
  canInteract,
  onLoginRequired,
}: {
  target: { postId: string } | { commentId: string };
  initial: string | null;
  count: number;
  canInteract: boolean;
  onLoginRequired?: () => void;
}) {
  const t = useTranslations("community");
  const msg = useMessage();
  const [mine, setMine] = useState<string | null>(initial);
  const [total, setTotal] = useState(count);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);

  function choose(kind: string | null) {
    setOpen(false);
    if (!canInteract) return onLoginRequired?.();
    const prev = mine;
    const prevTotal = total;
    setMine(kind);
    setTotal(total + (prev ? 0 : 1) - (kind ? 0 : prev ? 1 : 0));
    setError(null);
    start(async () => {
      const res = await setReactionAction({ ...target, kind });
      if (!res.ok) {
        setMine(prev);
        setTotal(prevTotal);
        setError(res.error);
      }
    });
  }

  const current = mine as ReactionKind | null;
  return (
    <div ref={box} className="relative flex items-center">
      <button
        type="button"
        onClick={() => choose(mine ? null : "like")}
        disabled={pending}
        aria-pressed={!!mine}
        data-testid="reaction-button"
        className={cn(
          "flex h-8 items-center gap-1.5 rounded-l-md px-2.5 text-sm hover:bg-surface-2",
          mine ? "text-accent" : "text-muted-foreground",
        )}
      >
        <span aria-hidden>{current ? REACTION_EMOJI[current] : REACTION_EMOJI.like}</span>
        <span>{current ? t(`reaction.${current}`) : t("reaction.like")}</span>
        <span className="tabular-nums" data-testid="reaction-count">
          {total}
        </span>
      </button>
      <button
        type="button"
        onClick={() => (canInteract ? setOpen((o) => !o) : onLoginRequired?.())}
        aria-label={t("reaction.label")}
        aria-expanded={open}
        className="flex h-8 items-center rounded-r-md px-1 text-muted-foreground hover:bg-surface-2"
      >
        <ChevronDown className="size-4" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute bottom-9 left-0 z-20 flex gap-1 rounded-full border border-border bg-surface p-1 shadow-lg">
          {REACTION_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="menuitemradio"
              aria-checked={mine === k}
              title={t(`reaction.${k}`)}
              aria-label={t(`reaction.${k}`)}
              onClick={() => choose(mine === k ? null : k)}
              className={cn("grid size-9 place-items-center rounded-full text-lg hover:bg-surface-2", mine === k && "bg-accent-soft")}
            >
              <span aria-hidden>{REACTION_EMOJI[k]}</span>
            </button>
          ))}
        </div>
      )}
      {error && (
        <span role="alert" className="ml-2 text-xs text-danger">
          {msg(error)}
        </span>
      )}
    </div>
  );
}

export function BookmarkButton({
  targetId,
  initial,
  kind = "post",
  withLabel = false,
}: {
  targetId: string;
  initial: boolean;
  kind?: BookmarkKind;
  /** Przycisk z tekstem (strony buildu i komponentu) zamiast samej ikony. */
  withLabel?: boolean;
}) {
  const t = useTranslations("community.actions");
  const [saved, setSaved] = useState(initial);
  const [pending, start] = useTransition();
  const label = saved ? t("unsave") : t("save");
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={saved}
      onClick={() => {
        const next = !saved;
        setSaved(next);
        start(async () => {
          const res = await setBookmarkAction(targetId, next, kind);
          if (!res.ok) setSaved(!next);
        });
      }}
      title={label}
      aria-label={withLabel ? undefined : label}
      data-testid="bookmark-button"
      className={cn(
        withLabel
          ? "inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-sm font-medium hover:bg-surface-2"
          : "grid size-8 place-items-center rounded-md hover:bg-surface-2",
        saved ? "text-accent" : withLabel ? "text-foreground" : "text-muted-foreground",
      )}
    >
      {saved ? <BookmarkCheck className="size-4" aria-hidden /> : <Bookmark className="size-4" aria-hidden />}
      {withLabel && <span>{saved ? t("saved") : t("save")}</span>}
    </button>
  );
}
