import type * as Leaflet from "leaflet";

/**
 * Mapa: Leaflet + kafelki OpenStreetMap (bez klucza i opłat).
 * Zasady użycia kafelków OSM: widoczna atrybucja, bez pobierania hurtowego i prefetchu,
 * zoom maks. 19, przeglądarka wysyła nagłówek Referer (Referrer-Policy: strict-origin-when-cross-origin).
 * https://operations.osmfoundation.org/policies/tiles/
 */
export const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';

/** Środek Polski i zoom pokazujący cały kraj. */
export const DEFAULT_VIEW = { center: [52.07, 19.48] as [number, number], zoom: 6 };

let leafletPromise: Promise<typeof Leaflet> | null = null;

/** Leaflet ładowany dopiero w przeglądarce (biblioteka odwołuje się do `window`). */
export function loadLeaflet(): Promise<typeof Leaflet> {
  leafletPromise ??= import("leaflet").then((m) => (m as unknown as { default?: typeof Leaflet }).default ?? (m as typeof Leaflet));
  return leafletPromise;
}

export function createMap(L: typeof Leaflet, el: HTMLElement, opts: Leaflet.MapOptions = {}): Leaflet.Map {
  const map = L.map(el, { zoomControl: true, attributionControl: true, worldCopyJump: true, ...opts });
  L.tileLayer(OSM_TILES, { maxZoom: 19, attribution: OSM_ATTRIBUTION }).addTo(map);
  return map;
}

/** Kolor akcentu z motywu (SVG w Leaflet potrzebuje konkretnej wartości). */
export function accentColor(): string {
  if (typeof window === "undefined") return "#2b9be0";
  return getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#2b9be0";
}

/** Dymek z nazwą jako węzeł tekstowy (Leaflet traktuje napisy jak HTML, więc nigdy nie podajemy mu tekstu użytkownika). */
export function textNode(text: string): HTMLElement {
  const el = document.createElement("span");
  el.textContent = text;
  return el;
}
