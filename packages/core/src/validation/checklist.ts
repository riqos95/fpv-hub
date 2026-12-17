import { z } from "zod";

/** Sekcje listy kontrolnej (CHECK w `checklist_items.section`). */
export const CHECKLIST_SECTIONS = ["pack", "preflight", "postflight"] as const;
export type ChecklistSection = (typeof CHECKLIST_SECTIONS)[number];

export const CHECKLIST_LIMITS = {
  labelMax: 120,
  /** Maks. własnych punktów na osobę (trigger w bazie, błąd P0413). */
  maxItems: 40,
  /** Zaznaczenia starsze niż tyle godzin są traktowane jako poprzedni lot i czyszczone. */
  stateTtlHours: 12,
} as const;

/** Punkty domyślne (teksty w tłumaczeniach: `checklist.items.<sekcja>.<id>`). */
export const DEFAULT_CHECKLIST: Record<ChecklistSection, readonly string[]> = {
  pack: ["batteries", "radio", "goggles", "spareProps", "tools", "lipoBag", "firstAid", "phone", "documents", "observer"],
  preflight: ["zones", "weather", "area", "observerReady", "channel", "props", "frame", "battery", "armSwitch", "link", "failsafe", "announce"],
  postflight: ["disarm", "temperature", "inspect", "notes", "storage", "endFlight"],
};

/** Identyfikator zaznaczenia: punkt domyślny `d:<sekcja>.<id>`, własny `c:<uuid>`. */
export const defaultItemKey = (section: ChecklistSection, id: string) => `d:${section}.${id}`;
export const customItemKey = (id: string) => `c:${id}`;

export const checklistItemSchema = z.object({
  section: z.enum(CHECKLIST_SECTIONS, { error: "checklist.errors.section" }),
  label: z
    .string()
    .trim()
    .min(1, "checklist.errors.labelRequired")
    .max(CHECKLIST_LIMITS.labelMax, "checklist.errors.labelTooLong"),
});
export type ChecklistItemInput = z.infer<typeof checklistItemSchema>;

/** Stan bieżącego lotu (trzymany w przeglądarce). */
export type ChecklistState = { checked: string[]; startedAt: number | null };

export const EMPTY_CHECKLIST_STATE: ChecklistState = { checked: [], startedAt: null };

const stateSchema = z.object({
  checked: z.array(z.string().max(80)).max(500),
  startedAt: z.number().int().positive().nullable(),
});

/** Odczyt zapisanego stanu: błędny lub starszy niż `stateTtlHours` → pusty. */
export function parseChecklistState(raw: string | null, now: number): ChecklistState {
  if (!raw) return EMPTY_CHECKLIST_STATE;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return EMPTY_CHECKLIST_STATE;
  }
  const parsed = stateSchema.safeParse(json);
  if (!parsed.success) return EMPTY_CHECKLIST_STATE;
  const { checked, startedAt } = parsed.data;
  if (startedAt === null || now - startedAt > CHECKLIST_LIMITS.stateTtlHours * 3_600_000 || startedAt > now + 60_000) {
    return EMPTY_CHECKLIST_STATE;
  }
  return { checked: [...new Set(checked)], startedAt };
}

/** Zaznacza / odznacza punkt. Pierwsze zaznaczenie rozpoczyna „lot” (czas do wygaszenia stanu). */
export function toggleChecklistItem(state: ChecklistState, key: string, now: number): ChecklistState {
  const has = state.checked.includes(key);
  const checked = has ? state.checked.filter((k) => k !== key) : [...state.checked, key];
  if (checked.length === 0) return EMPTY_CHECKLIST_STATE;
  return { checked, startedAt: state.startedAt ?? now };
}

/** Postęp dla zbioru punktów (zaznaczenia usuniętych punktów nie są liczone). */
export function checklistProgress(keys: readonly string[], checked: readonly string[]) {
  const set = new Set(checked);
  const done = keys.filter((k) => set.has(k)).length;
  return { done, total: keys.length, complete: keys.length > 0 && done === keys.length };
}
