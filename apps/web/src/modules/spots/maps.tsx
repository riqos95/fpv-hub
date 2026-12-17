"use client";

import "leaflet/dist/leaflet.css";
import { SPOT_FUZZ, parseLatLng, publicPosition } from "@fpv/core";
import type * as Leaflet from "leaflet";
import { Crosshair, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { DEFAULT_VIEW, accentColor, createMap, loadLeaflet, textNode } from "./leaflet";

export type MapSpot = { id: string; name: string; lat: number; lng: number; approx: boolean };

/** Tworzy mapę w elemencie po załadowaniu Leaflet; sprząta przy odmontowaniu. */
function useLeafletMap(opts: Leaflet.MapOptions) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ L: typeof Leaflet; map: Leaflet.Map } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let map: Leaflet.Map | null = null;
    let cancelled = false;
    loadLeaflet()
      .then((L) => {
        if (cancelled || !ref.current) return;
        map = createMap(L, ref.current, opts);
        setState({ L, map });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      map?.remove();
      setState(null);
    };
    // Mapa tworzona raz; zmiany widoku robią efekty niżej.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { ref, ...state, failed };
}

function MapFrame({ mapRef, failed, className, label }: { mapRef: React.RefObject<HTMLDivElement | null>; failed: boolean; className?: string; label: string }) {
  const t = useTranslations("spots.map");
  return (
    <div className={cn("relative isolate overflow-hidden rounded-lg border border-border bg-surface-2", className)}>
      <div ref={mapRef} className="size-full" role="region" aria-label={label} data-testid="spot-map" />
      {failed && <p className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-muted-foreground">{t("failed")}</p>}
    </div>
  );
}

/** Znacznik miejscówki: punkt, a dla przybliżonej pozycji także okrąg pokazujący obszar niepewności. */
function addSpotLayer(L: typeof Leaflet, layer: Leaflet.LayerGroup, s: MapSpot, color: string, onClick?: () => void) {
  if (s.approx) {
    L.circle([s.lat, s.lng], { radius: SPOT_FUZZ.radiusM, color, weight: 1, fillOpacity: 0.12, interactive: false }).addTo(layer);
  }
  const marker = L.circleMarker([s.lat, s.lng], { radius: 8, color: "#fff", weight: 2, fillColor: color, fillOpacity: 0.95 })
    .bindTooltip(textNode(s.name), { direction: "top", offset: [0, -8] })
    .addTo(layer);
  if (onClick) marker.on("click", onClick);
  return marker;
}

/** Mapa wielu miejscówek; kliknięcie wybiera miejscówkę (szczegóły pokazuje rodzic). */
export function SpotsMap({ spots, selectedId, onSelect, className }: { spots: MapSpot[]; selectedId?: string | null; onSelect?: (id: string) => void; className?: string }) {
  const t = useTranslations("spots.map");
  const { ref, L, map, failed } = useLeafletMap({ center: DEFAULT_VIEW.center, zoom: DEFAULT_VIEW.zoom });
  const layerRef = useRef<Leaflet.LayerGroup | null>(null);
  const fitted = useRef(false);

  useEffect(() => {
    if (!L || !map) return;
    layerRef.current?.remove();
    const layer = L.layerGroup().addTo(map);
    layerRef.current = layer;
    const color = accentColor();
    for (const s of spots) addSpotLayer(L, layer, s, color, onSelect ? () => onSelect(s.id) : undefined);
    if (!fitted.current && spots.length) {
      fitted.current = true;
      map.fitBounds(L.latLngBounds(spots.map((s) => [s.lat, s.lng])), { padding: [32, 32], maxZoom: 12 });
    }
    return () => {
      layer.remove();
    };
  }, [L, map, spots, onSelect]);

  useEffect(() => {
    if (!map || !selectedId) return;
    const s = spots.find((x) => x.id === selectedId);
    if (s) map.panTo([s.lat, s.lng]);
  }, [map, selectedId, spots]);

  return <MapFrame mapRef={ref} failed={failed} className={className} label={t("label")} />;
}

/** Mapa jednej miejscówki (strona szczegółów). */
export function SpotMap({ spot, className }: { spot: MapSpot; className?: string }) {
  const t = useTranslations("spots.map");
  const { ref, L, map, failed } = useLeafletMap({ center: [spot.lat, spot.lng], zoom: spot.approx ? 12 : 15 });
  useEffect(() => {
    if (!L || !map) return;
    const layer = L.layerGroup().addTo(map);
    addSpotLayer(L, layer, spot, accentColor());
    return () => {
      layer.remove();
    };
  }, [L, map, spot]);
  return <MapFrame mapRef={ref} failed={failed} className={className} label={t("label")} />;
}

/**
 * Wybór lokalizacji: kliknięcie mapy, „moja lokalizacja” albo wklejone współrzędne.
 * Podgląd pokazuje, co zobaczą inni (pozycja zaokrąglona, gdy dokładna jest ukryta).
 */
export function LocationPicker({
  value,
  onChange,
  hideExact,
  error,
}: {
  value: { lat: number; lng: number } | null;
  onChange: (v: { lat: number; lng: number }) => void;
  hideExact: boolean;
  error?: string | null;
}) {
  const t = useTranslations("spots.picker");
  const uid = useId();
  const { ref, L, map, failed } = useLeafletMap(
    value ? { center: [value.lat, value.lng], zoom: 14 } : { center: DEFAULT_VIEW.center, zoom: DEFAULT_VIEW.zoom },
  );
  const [text, setText] = useState(value ? `${value.lat}, ${value.lng}` : "");
  const [textError, setTextError] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  // Kliknięcie mapy ustawia punkt.
  useEffect(() => {
    if (!map) return;
    const handler = (e: Leaflet.LeafletMouseEvent) => {
      const v = { lat: Math.round(e.latlng.lat * 1e6) / 1e6, lng: Math.round(e.latlng.wrap().lng * 1e6) / 1e6 };
      setText(`${v.lat}, ${v.lng}`);
      setTextError(false);
      onChangeRef.current(v);
    };
    map.on("click", handler);
    return () => {
      map.off("click", handler);
    };
  }, [map]);

  // Znacznik dokładny (widzi tylko autor) i podgląd pozycji publicznej.
  useEffect(() => {
    if (!L || !map || !value) return;
    const color = accentColor();
    const layer = L.layerGroup().addTo(map);
    L.circleMarker([value.lat, value.lng], { radius: 7, color: "#fff", weight: 2, fillColor: color, fillOpacity: 1 }).addTo(layer);
    if (hideExact) {
      const p = publicPosition(value.lat, value.lng, true);
      L.circle([p.lat, p.lng], { radius: SPOT_FUZZ.radiusM, color, weight: 1, dashArray: "4 4", fillOpacity: 0.08, interactive: false }).addTo(layer);
    }
    return () => {
      layer.remove();
    };
  }, [L, map, value, hideExact]);

  function applyText() {
    const v = parseLatLng(text);
    setTextError(!v);
    if (!v) return;
    onChange(v);
    map?.setView([v.lat, v.lng], Math.max(map.getZoom(), 14));
  }

  function locate() {
    setGeoError(null);
    if (!("geolocation" in navigator)) return setGeoError(t("geoUnavailable"));
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const v = { lat: Math.round(pos.coords.latitude * 1e6) / 1e6, lng: Math.round(pos.coords.longitude * 1e6) / 1e6 };
        setText(`${v.lat}, ${v.lng}`);
        onChange(v);
        map?.setView([v.lat, v.lng], 15);
      },
      () => {
        setLocating(false);
        setGeoError(t("geoDenied"));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  return (
    <div className="space-y-3" data-testid="location-picker">
      <p className="text-sm text-muted-foreground">{t("hint")}</p>
      <MapFrame mapRef={ref} failed={failed} className="h-72 sm:h-96" label={t("label")} />
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-coords`}>{t("coords")}</Label>
          <Input
            id={`${uid}-coords`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyText();
              }
            }}
            placeholder={t("coordsPlaceholder")}
            inputMode="decimal"
            aria-invalid={textError || !!error || undefined}
            data-testid="spot-coords"
          />
        </div>
        <Button type="button" variant="secondary" onClick={applyText} data-testid="spot-coords-apply">
          {t("apply")}
        </Button>
        <Button type="button" variant="secondary" onClick={locate} disabled={locating}>
          {locating ? <Loader2 className="animate-spin" aria-hidden /> : <Crosshair aria-hidden />}
          {t("locate")}
        </Button>
      </div>
      {(textError || geoError || error) && (
        <p role="alert" className="text-xs text-danger">
          {textError ? t("coordsInvalid") : (geoError ?? error)}
        </p>
      )}
      {value && (
        <p className="text-xs text-muted-foreground" data-testid="spot-public-preview">
          {hideExact
            ? t("publicApprox", { lat: publicPosition(value.lat, value.lng, true).lat, lng: publicPosition(value.lat, value.lng, true).lng })
            : t("publicExact", { lat: value.lat, lng: value.lng })}
        </p>
      )}
    </div>
  );
}
