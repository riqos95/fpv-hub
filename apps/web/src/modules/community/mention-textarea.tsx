"use client";

import { mentionQuery } from "@fpv/core";
import { type AuthorSummary, avatarUrl, suggestMentions } from "@fpv/db";
import { useTranslations } from "next-intl";
import { type ComponentProps, useEffect, useId, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Textarea } from "@/components/ui/input";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { loadBrowserClient } from "@/lib/supabase/lazy";
import { cn } from "@/lib/utils";

type Props = Omit<ComponentProps<"textarea">, "value" | "onChange"> & { value: string; onValueChange: (value: string) => void };

/** Pole tekstowe z podpowiedziami nicków po wpisaniu „@”. Powiadomienia wysyła baza po publikacji. */
export function MentionTextarea({ value, onValueChange, ...props }: Props) {
  const t = useTranslations("community.mention");
  const listId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<{ start: number; text: string } | null>(null);
  const [found, setFound] = useState<{ text: string; people: AuthorSummary[] } | null>(null);
  const [active, setActive] = useState(0);
  const text = query?.text ?? null;

  useEffect(() => {
    if (text === null) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const db = await loadBrowserClient();
      // Bez sieci po prostu nie ma podpowiedzi; nick można wpisać ręcznie.
      const people = db ? await suggestMentions(db, text).catch(() => []) : [];
      if (stale) return;
      setFound({ text, people });
      setActive(0);
    }, 150);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [text]);

  const people = query && found?.text === query.text ? found.people : [];
  const open = people.length > 0;
  const env = getSupabaseEnv();

  function track(el: HTMLTextAreaElement) {
    setQuery(el.selectionStart === el.selectionEnd ? mentionQuery(el.value, el.selectionStart) : null);
  }

  function pick(p: AuthorSummary) {
    if (!query) return;
    const before = `${value.slice(0, query.start)}@${p.username} `;
    onValueChange(before + value.slice(query.start + 1 + query.text.length).replace(/^ /, ""));
    setQuery(null);
    requestAnimationFrame(() => {
      field.current?.focus();
      field.current?.setSelectionRange(before.length, before.length);
    });
  }

  return (
    <div className="relative">
      <Textarea
        {...props}
        ref={field}
        value={value}
        aria-autocomplete="list"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onChange={(e) => {
          onValueChange(e.target.value);
          track(e.target);
        }}
        onClick={(e) => track(e.currentTarget)}
        onBlur={() => setQuery(null)}
        onKeyDown={(e) => {
          if (!open || e.nativeEvent.isComposing) return;
          if (e.key === "ArrowDown") setActive((active + 1) % people.length);
          else if (e.key === "ArrowUp") setActive((active + people.length - 1) % people.length);
          else if (e.key === "Enter" || e.key === "Tab") pick(people[active]!);
          else if (e.key === "Escape") setQuery(null);
          else return;
          e.preventDefault();
        }}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("list")}
          data-testid="mention-list"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 max-w-sm overflow-y-auto rounded-md border border-border bg-surface p-1 shadow-lg"
        >
          {people.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // Pole nie może stracić fokusu (na telefonie schowałaby się klawiatura).
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(p)}
              className={cn("flex min-h-11 cursor-pointer items-center gap-2.5 rounded px-2.5 py-1.5 text-sm hover:bg-surface-2", i === active && "bg-surface-2")}
            >
              <Avatar src={env ? avatarUrl(env.url, p.avatar_path) : null} name={p.display_name ?? p.username} className="size-7" />
              <span className="min-w-0 truncate">
                <span className="font-medium">@{p.username}</span>
                {p.display_name && <span className="ml-1.5 text-muted-foreground">{p.display_name}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
