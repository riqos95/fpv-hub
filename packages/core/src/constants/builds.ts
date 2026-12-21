// Stałe buildów i komponentów bez zod (używane też na listach w przeglądarce).
/** Miejsca na części w buildzie (CHECK w `build_components.slot`), w kolejności wyświetlania. */
export const BUILD_SLOTS = [
  "frame",
  "fc",
  "esc",
  "motors",
  "props",
  "camera",
  "vtx",
  "receiver",
  "antenna",
  "gps",
  "battery",
  "other",
] as const;
export type BuildSlot = (typeof BUILD_SLOTS)[number];

/** Kategoria katalogu podpowiadana dla miejsca (slug z `component_categories`); null = dowolna. */
export const SLOT_CATEGORY: Record<BuildSlot, string | null> = {
  frame: "frames",
  fc: "flight-controllers",
  esc: "esc",
  motors: "motors",
  props: "props",
  camera: "cameras",
  vtx: "vtx",
  receiver: "receivers",
  antenna: "antennas",
  gps: "gps",
  battery: "batteries",
  other: null,
};

/** Domyślna ilość części w miejscu (np. 4 silniki). */
export const SLOT_DEFAULT_QTY: Partial<Record<BuildSlot, number>> = { motors: 4 };

export const BUILD_SORTS = ["new", "top", "price_asc", "price_desc"] as const;
export type BuildSort = (typeof BUILD_SORTS)[number];

export const COMPONENT_SORTS = ["new", "name", "top", "price_asc", "price_desc"] as const;
export type ComponentSort = (typeof COMPONENT_SORTS)[number];

export const BUILD_LIMITS = {
  nameMax: 100,
  descriptionMax: 5000,
  partsMax: 30,
  partNameMax: 120,
  partManufacturerMax: 80,
  partNotesMax: 300,
  quantityMax: 16,
  weightMaxG: 20000,
  priceMax: 99999.99,
  imagesMax: 4,
  pageSize: 24,
  compareMax: 3,
} as const;

export const COMPONENT_LIMITS = {
  pageSize: 24,
  reviewBodyMax: 2000,
  compareMax: 3,
  searchMax: 60,
} as const;
