"use client";

import { normalizeCity } from "@fpv/core";
import { type City, searchCities } from "@fpv/db";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { loadBrowserClient } from "@/lib/supabase/lazy";
import { cn } from "@/lib/utils";

/** Wybór miejscowości z listy (combobox). Własny tekst bez wyboru = brak miasta. */
export function CityPicker({ id, value, onChange, error }: { id: string; value: City | null; onChange: (city: City | null) => void; error?: string | null }) {
  const t = useTranslations("crew");
  const [text, setText] = useState(value?.name ?? "");
  const [focused, setFocused] = useState(false);
  const [found, setFound] = useState<{ text: string; cities: City[] } | null>(null);
  const [active, setActive] = useState(0);
  const listId = `${id}-list`;
  const searching = focused && !value && text.trim().length >= 2;

  useEffect(() => {
    if (!searching) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const db = await loadBrowserClient();
      const cities = db ? await searchCities(db, normalizeCity(text)).catch(() => null) : null;
      if (stale || !cities) return;
      setFound({ text, cities });
      setActive(0);
    }, 200);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [text, searching]);

  const ready = searching && found?.text === text;
  const cities = ready ? found.cities : [];
  const open = cities.length > 0;

  function pick(city: City) {
    onChange(city);
    setText(city.name);
  }

  return (
    <div className="relative">
      <Input
        {...fieldAria(id, error, true)}
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        maxLength={60}
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          setText(e.target.value);
          if (value) onChange(null);
        }}
        onKeyDown={(e) => {
          if (!open || e.nativeEvent.isComposing) return;
          if (e.key === "ArrowDown") setActive((active + 1) % cities.length);
          else if (e.key === "ArrowUp") setActive((active + cities.length - 1) % cities.length);
          else if (e.key === "Enter") pick(cities[active]!);
          else return;
          e.preventDefault();
        }}
      />
      {value && <p className="mt-1 text-xs text-muted-foreground">{value.region}</p>}
      {ready && !open && <p className="mt-1 text-xs text-muted-foreground">{t("cityNone")}</p>}
      <ul
        id={listId}
        role="listbox"
        aria-label={t("cityList")}
        hidden={!open}
        className="absolute inset-x-0 top-11 z-30 max-h-72 overflow-y-auto rounded-md border border-border bg-surface p-1 shadow-lg"
      >
        {cities.map((c, i) => (
          <li
            key={c.id}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            // Pole nie może stracić fokusu (na telefonie schowałaby się klawiatura).
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick(c)}
            className={cn("flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded px-2.5 py-1.5 text-sm hover:bg-surface-2", i === active && "bg-surface-2")}
          >
            <span className="font-medium">{c.name}</span>
            <span className="text-xs text-muted-foreground">{c.region}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
