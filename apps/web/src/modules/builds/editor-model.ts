import { type BuildSlot, SLOT_DEFAULT_QTY } from "@fpv/core";
import type { PickerItem } from "./actions";

/** Model edytora buildu (wspólny dla serwera i klienta). */
export type EditorPart = {
  key: string;
  slot: BuildSlot;
  component: PickerItem | null;
  customName: string;
  /** Producent części spoza bazy (razem z nazwą trafia do bazy części). */
  manufacturer: string;
  quantity: string;
  price: string;
  notes: string;
};

export type EditorInitial = {
  id: string | null;
  name: string;
  category: string;
  purpose: string;
  videoSystem: string;
  controlSystem: string;
  weightG: string;
  description: string;
  published: boolean;
  parts: EditorPart[];
  media: { id: string; url: string }[];
};

let keySeq = 0;
const newKey = () => `p${Date.now().toString(36)}${(keySeq++).toString(36)}`;

export function emptyPart(slot: BuildSlot): EditorPart {
  return { key: newKey(), slot, component: null, customName: "", manufacturer: "", quantity: String(SLOT_DEFAULT_QTY[slot] ?? 1), price: "", notes: "" };
}

