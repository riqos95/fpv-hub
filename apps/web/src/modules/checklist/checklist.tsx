"use client";

import {
  CHECKLIST_LIMITS,
  CHECKLIST_SECTIONS,
  type ChecklistSection,
  type ChecklistState,
  DEFAULT_CHECKLIST,
  EMPTY_CHECKLIST_STATE,
  checklistProgress,
  customItemKey,
  defaultItemKey,
  parseChecklistState,
  toggleChecklistItem,
} from "@fpv/core";
import type { ChecklistItem } from "@fpv/db";
import { Check, PartyPopper, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  type FormEvent,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { addChecklistItemAction, deleteChecklistItemAction } from "./actions";

/**
 * Zaznaczenia bieżącego lotu trzyma przeglądarka (localStorage): to tymczasowy stan,
 * który ma działać także bez konta i bez zasięgu. Własne punkty listy są w bazie.
 */
const STORAGE_KEY = "fpv.checklist.v1";
const EVENT = "fpv-checklist-change";

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

let cache: { raw: string | null; value: ChecklistState } = {
  raw: null,
  value: EMPTY_CHECKLIST_STATE,
};

/** Stabilny odczyt stanu (ten sam obiekt, dopóki zapis się nie zmieni). Stary stan wygasa. */
function snapshot(): ChecklistState {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return EMPTY_CHECKLIST_STATE;
  }
  if (raw === cache.raw) return cache.value;
  cache = { raw, value: parseChecklistState(raw, Date.now()) };
  return cache.value;
}

function save(state: ChecklistState) {
  try {
    if (state.checked.length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Tryb prywatny bez localStorage: lista działa, ale nie pamięta zaznaczeń.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Czas zaznaczenia (wywoływane tylko w obsłudze kliknięcia, nie w renderze). */
const now = () => Date.now();

type Row = { key: string; label: string; custom?: ChecklistItem };

export function Checklist({
  initialItems,
  signedIn,
}: {
  initialItems: ChecklistItem[];
  signedIn: boolean;
}) {
  const t = useTranslations("checklist");
  const tAll = useTranslations();
  const state = useSyncExternalStore(
    subscribe,
    snapshot,
    () => EMPTY_CHECKLIST_STATE,
  );
  const [items, setItems] = useState(initialItems);
  const [undo, setUndo] = useState<ChecklistState | null>(null);

  const rows: Record<ChecklistSection, Row[]> = {
    pack: [],
    preflight: [],
    postflight: [],
  };
  for (const section of CHECKLIST_SECTIONS) {
    rows[section] = [
      ...DEFAULT_CHECKLIST[section].map((id) => ({
        key: defaultItemKey(section, id),
        label: t(`items.${section}.${id}` as "items.pack.batteries"),
      })),
      ...items
        .filter((i) => i.section === section)
        .map((i) => ({ key: customItemKey(i.id), label: i.label, custom: i })),
    ];
  }
  const allKeys = CHECKLIST_SECTIONS.flatMap((s) => rows[s].map((r) => r.key));
  const total = checklistProgress(allKeys, state.checked);
  const preflight = checklistProgress(
    rows.preflight.map((r) => r.key),
    state.checked,
  );

  const toggle = (key: string) => {
    setUndo(null);
    save(toggleChecklistItem(state, key, now()));
  };
  const reset = () => {
    setUndo(state);
    save(EMPTY_CHECKLIST_STATE);
  };

  return (
    <div className="space-y-6">
      <Card className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 space-y-3 p-4 md:top-4 bg-surface backdrop-blur-none">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-medium" data-testid="checklist-progress">
            {t("progress", { done: total.done, total: total.total })}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={reset}
            disabled={state.checked.length === 0}
            data-testid="checklist-reset"
          >
            <RotateCcw aria-hidden />
            {t("newFlight")}
          </Button>
        </div>
        <div
          role="progressbar"
          aria-label={t("progressLabel")}
          aria-valuemin={0}
          aria-valuemax={total.total}
          aria-valuenow={total.done}
          className="h-2 overflow-hidden rounded-full bg-surface-2"
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{
              width: `${total.total ? (total.done / total.total) * 100 : 0}%`,
            }}
          />
        </div>
        {undo && (
          <p
            className="flex items-center gap-2 text-sm text-muted-foreground"
            role="status"
          >
            {t("resetDone")}
            <button
              type="button"
              className="font-medium text-accent hover:underline"
              onClick={() => {
                save(undo);
                setUndo(null);
              }}
              data-testid="checklist-undo"
            >
              {t("undo")}
            </button>
          </p>
        )}
      </Card>

      {CHECKLIST_SECTIONS.map((section) => {
        const progress = checklistProgress(
          rows[section].map((r) => r.key),
          state.checked,
        );
        return (
          <section
            key={section}
            aria-labelledby={`cl-${section}`}
            className="space-y-3"
            data-testid={`checklist-${section}`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <h2
                id={`cl-${section}`}
                className="text-lg font-semibold tracking-tight"
              >
                {t(`sections.${section}`)}
              </h2>
              <span
                className={cn(
                  "text-sm",
                  progress.complete ? "text-success" : "text-muted-foreground",
                )}
              >
                {t("progress", { done: progress.done, total: progress.total })}
              </span>
            </div>
            <Card className="divide-y divide-border/60 overflow-hidden">
              {rows[section].map((row) => (
                <ChecklistRow
                  key={row.key}
                  row={row}
                  checked={state.checked.includes(row.key)}
                  onToggle={() => toggle(row.key)}
                  onDeleted={(id) =>
                    setItems((list) => list.filter((i) => i.id !== id))
                  }
                />
              ))}
            </Card>
            {section === "preflight" && preflight.complete && (
              <Alert variant="success" data-testid="checklist-ready">
                <span className="inline-flex items-center gap-2 font-medium">
                  <PartyPopper className="size-4" aria-hidden />
                  {t("ready")}
                </span>
              </Alert>
            )}
            {signedIn && (
              <AddItemForm
                section={section}
                sectionLabel={t(`sections.${section}`)}
                full={items.length >= CHECKLIST_LIMITS.maxItems}
                onAdded={(item) => setItems((list) => [...list, item])}
                translateError={(key) => tAll(key as "checklist.errors.full")}
              />
            )}
          </section>
        );
      })}

      {total.complete && (
        <Alert variant="success" data-testid="checklist-all-done">
          {t("allDone")}
        </Alert>
      )}

      {signedIn ? (
        <p
          className="text-xs text-muted-foreground"
          data-testid="checklist-limit"
        >
          {t("custom.limit", {
            count: items.length,
            max: CHECKLIST_LIMITS.maxItems,
          })}
        </p>
      ) : (
        <Alert variant="info" data-testid="checklist-login">
          <Link
            href={{ pathname: "/auth/login", query: { next: "/checklist" } }}
            className="hover:underline"
          >
            {t("custom.loginToAdd")}
          </Link>
        </Alert>
      )}
    </div>
  );
}

function ChecklistRow({
  row,
  checked,
  onToggle,
  onDeleted,
}: {
  row: Row;
  checked: boolean;
  onToggle: () => void;
  onDeleted: (id: string) => void;
}) {
  const t = useTranslations("checklist");
  const tAll = useTranslations();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div
      className="flex items-center gap-3 px-4 py-3"
      data-testid="checklist-item"
    >
      <label className="flex min-h-8 flex-1 cursor-pointer items-center gap-3 text-sm select-none">
        <span className="relative grid size-6 shrink-0 place-items-center">
          <input
            type="checkbox"
            checked={checked}
            onChange={onToggle}
            className="peer size-6 cursor-pointer appearance-none rounded-[0.4rem] border-2 border-border transition-colors checked:border-accent checked:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          <Check
            aria-hidden
            strokeWidth={3}
            className="pointer-events-none absolute size-4 text-accent-foreground opacity-0 peer-checked:opacity-100"
          />
        </span>
        <span
          className={cn(
            "min-w-0 flex-1 break-words",
            checked && "text-muted-foreground line-through",
          )}
        >
          {row.label}
          {row.custom && (
            <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-[0.7rem] font-medium text-accent no-underline">
              {t("custom.badge")}
            </span>
          )}
        </span>
      </label>
      {row.custom && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("custom.delete", { label: row.custom.label })}
          disabled={pending}
          data-testid="checklist-delete"
          onClick={() =>
            start(async () => {
              const res = await deleteChecklistItemAction(row.custom!.id);
              if (res.ok) onDeleted(row.custom!.id);
              else setError(res.error);
            })
          }
        >
          <Trash2 aria-hidden />
        </Button>
      )}
      {error && (
        <p className="text-xs text-danger" role="alert">
          {tAll(error as "checklist.errors.full")}
        </p>
      )}
    </div>
  );
}

function AddItemForm({
  section,
  sectionLabel,
  full,
  onAdded,
  translateError,
}: {
  section: ChecklistSection;
  sectionLabel: string;
  full: boolean;
  onAdded: (item: ChecklistItem) => void;
  translateError: (key: string) => string;
}) {
  const t = useTranslations("checklist");
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const inputId = `cl-add-${section}`;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await addChecklistItemAction({ section, label });
      if (!res.ok) return setError(res.error);
      if (res.data) onAdded(res.data);
      setLabel("");
    });
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-1"
      data-testid={`checklist-add-${section}`}
    >
      <label htmlFor={inputId} className="sr-only">
        {t("custom.addLabel", { section: sectionLabel })}
      </label>
      <div className="flex gap-2">
        <Input
          id={inputId}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={CHECKLIST_LIMITS.labelMax}
          placeholder={t("custom.placeholder")}
          disabled={full || pending}
        />
        <Button
          type="submit"
          variant="secondary"
          disabled={full || pending || label.trim() === ""}
        >
          <Plus aria-hidden />
          {t("custom.add")}
        </Button>
      </div>
      {(error || full) && (
        <p className="text-xs text-danger" role="alert">
          {full ? t("errors.full") : translateError(error!)}
        </p>
      )}
    </form>
  );
}
