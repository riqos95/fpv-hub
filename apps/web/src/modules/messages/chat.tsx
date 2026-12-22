"use client";

import { MESSAGE_BODY_MAX } from "@fpv/core";
import { type ChatMessage, listMessages } from "@fpv/db";
import { Ban, Flag, Loader2, Send, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { loadBrowserClient } from "@/lib/supabase/lazy";
import { cn } from "@/lib/utils";
import { useMessage } from "@/modules/auth/form-parts";
import { communityErrorKey } from "@/modules/community/errors";
import { UserText } from "@/modules/community/post-parts";
import { ReportDialog } from "@/modules/community/report-dialog";

const POLL_MS = 5_000;
const IDLE_POLL_MS = 30_000;
const IDLE_AFTER_MS = 5 * 60_000;

function merge(prev: ChatMessage[], next: ChatMessage[]): ChatMessage[] {
  const known = new Set(prev.map((m) => m.id));
  const fresh = next.filter((m) => !known.has(m.id));
  return fresh.length ? [...prev, ...fresh].sort((a, b) => a.id - b.id) : prev;
}

/** Rozmowa z jedną osobą. Nowe wiadomości pobierane co kilka sekund, tylko gdy ekran jest widoczny. */
export function Chat({
  me,
  peer,
  initial,
  initialHasMore,
  initialBlocked,
}: {
  me: string;
  peer: { id: string; name: string };
  initial: ChatMessage[];
  initialHasMore: boolean;
  initialBlocked: boolean;
}) {
  const t = useTranslations("messages");
  const msg = useMessage();
  const format = useFormatter();
  const [items, setItems] = useState(initial);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [blocked, setBlocked] = useState(initialBlocked);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState<number | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const lastId = useRef(initial.at(-1)?.id ?? 0);
  const newest = items.at(-1)?.id ?? 0;

  // Nowa wiadomość na dole: przewijamy (wczytanie starszych nie zmienia `newest`).
  useLayoutEffect(() => {
    lastId.current = Math.max(lastId.current, newest);
    window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [newest]);

  const sync = useCallback(async () => {
    const db = await loadBrowserClient();
    const { data } = db ? await db.rpc("sync_messages", { p_peer: peer.id, p_after: lastId.current }) : { data: null };
    if (!data?.length) return false;
    setItems((prev) => merge(prev, data));
    return true;
  }, [peer.id]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let lastActive = Date.now();
    let first = true;
    const tick = async () => {
      if (!document.hidden) {
        // Brak sieci: następna próba za chwilę.
        const got = await sync().catch(() => false);
        if (got) lastActive = Date.now();
        if (first || got) window.dispatchEvent(new Event("fpv:messages-read"));
        first = false;
      }
      if (!stopped) timer = setTimeout(tick, Date.now() - lastActive > IDLE_AFTER_MS ? IDLE_POLL_MS : POLL_MS);
    };
    const wake = () => {
      lastActive = Date.now();
      clearTimeout(timer);
      if (!stopped && !document.hidden) void tick();
    };
    void tick();
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [sync]);

  async function run(work: (db: NonNullable<Awaited<ReturnType<typeof loadBrowserClient>>>) => Promise<{ code?: string | null } | null>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const db = await loadBrowserClient();
      const err = db ? await work(db) : {};
      if (err) setError(communityErrorKey(err));
      return !err;
    } catch {
      setError("community.errors.generic");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const text = body.trim();
    if (!text || busy) return;
    const ok = await run(async (db) => (await db.rpc("send_message", { p_to: peer.id, p_body: text })).error);
    if (!ok) return;
    setBody("");
    await sync().catch(() => undefined);
    field.current?.focus();
  }

  async function older() {
    await run(async (db) => {
      const res = await listMessages(db, me, peer.id, items[0]?.id);
      const height = document.documentElement.scrollHeight;
      setItems((prev) => merge(prev, res.messages));
      setHasMore(res.hasMore);
      requestAnimationFrame(() => window.scrollBy({ top: document.documentElement.scrollHeight - height }));
      return null;
    });
  }

  async function remove(id: number) {
    if (!window.confirm(t("deleteConfirm"))) return;
    if (await run(async (db) => (await db.from("messages").delete().eq("id", id)).error)) setItems((prev) => prev.filter((m) => m.id !== id));
  }

  async function toggleBlock() {
    if (!blocked && !window.confirm(t("blockConfirm", { name: peer.name }))) return;
    const ok = await run(async (db) =>
      blocked
        ? (await db.from("user_blocks").delete().eq("blocked_id", peer.id)).error
        : (await db.from("user_blocks").insert({ blocked_id: peer.id })).error,
    );
    if (ok) setBlocked(!blocked);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{t("privacy")}</p>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={toggleBlock} data-testid="block-user">
          <Ban aria-hidden />
          {blocked ? t("unblock") : t("block")}
        </Button>
      </div>
      {hasMore && (
        <div className="text-center">
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={older}>
            {t("older")}
          </Button>
        </div>
      )}
      {items.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">{t("emptyChat", { name: peer.name })}</p>}
      <ol className="space-y-3" aria-live="polite" data-testid="message-items">
        {items.map((m) => {
          const mine = m.sender_id === me;
          return (
            <li key={m.id} className={cn("flex flex-col gap-1", mine ? "items-end" : "items-start")} data-testid="message" data-mine={mine || undefined}>
              <span className="sr-only">{mine ? t("fromMe") : t("from", { name: peer.name })}</span>
              <UserText
                text={m.body}
                className={cn("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm md:max-w-[70%]", mine ? "rounded-br-md bg-accent-soft" : "rounded-bl-md border border-border bg-surface")}
              />
              <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <time dateTime={m.created_at}>{format.dateTime(new Date(m.created_at), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => (mine ? remove(m.id) : setReporting(m.id))}
                  aria-label={mine ? t("delete") : t("report")}
                  title={mine ? t("delete") : t("report")}
                  className="grid size-7 place-items-center rounded hover:bg-surface-2 hover:text-foreground"
                >
                  {mine ? <Trash2 className="size-3.5" aria-hidden /> : <Flag className="size-3.5" aria-hidden />}
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="sticky bottom-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom))] z-10 -mx-1 space-y-2 bg-background/95 px-1 py-2 backdrop-blur-sm md:bottom-0">
        {error && <Alert variant="danger">{msg(error)}</Alert>}
        {blocked ? (
          <Alert data-testid="blocked-note">{t("blockedNote", { name: peer.name })}</Alert>
        ) : (
          <form
            className="flex items-end gap-2"
            data-testid="message-form"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <Textarea
              ref={field}
              aria-label={t("placeholder")}
              placeholder={t("placeholder")}
              value={body}
              maxLength={MESSAGE_BODY_MAX}
              rows={1}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => {
                // Komputer: Enter wysyła, Shift+Enter nowa linia. Telefon: Enter = nowa linia.
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || !window.matchMedia("(pointer: fine)").matches) return;
                e.preventDefault();
                void send();
              }}
              className="field-sizing-content max-h-40 min-h-11"
            />
            <Button type="submit" size="icon" className="size-11 shrink-0" disabled={busy || !body.trim()} aria-label={t("send")}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
            </Button>
          </form>
        )}
      </div>
      {reporting !== null && <ReportDialog open onClose={() => setReporting(null)} targetType="message" targetId={String(reporting)} />}
    </div>
  );
}
