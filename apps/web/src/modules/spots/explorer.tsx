"use client";

import { MapPin, Star, X } from "lucide-react";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { MapSpot } from "./maps";

// Leaflet działa tylko w przeglądarce: mapa bez renderowania na serwerze.
const SpotsMap = dynamic(() => import("./maps").then((m) => m.SpotsMap), {
  ssr: false,
  loading: () => <div className="h-[22rem] animate-pulse rounded-lg border border-border bg-surface-2 sm:h-[30rem]" />,
});

export type ExplorerSpot = MapSpot & { terrain: string; ratingAvg: number | null; ratingCount: number };

/** Mapa miejscówek z kartą wybranej miejscówki. */
export function SpotsExplorer({ spots }: { spots: ExplorerSpot[] }) {
  const t = useTranslations("spots");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const onSelect = useCallback((id: string) => setSelectedId(id), []);
  const selected = spots.find((s) => s.id === selectedId) ?? null;

  return (
    <div className="space-y-3">
      <SpotsMap spots={spots} selectedId={selectedId} onSelect={onSelect} className="h-[22rem] sm:h-[30rem]" />
      {selected && (
        <Card className="flex items-start gap-3 p-4" data-testid="spot-selected">
          <MapPin className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
          <div className="min-w-0 flex-1 space-y-1">
            <Link href={`/spots/${selected.id}`} className="font-semibold hover:text-accent">
              {selected.name}
            </Link>
            <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              <span>{t(`terrain.${selected.terrain as "field"}`)}</span>
              {selected.ratingAvg !== null && (
                <span className="inline-flex items-center gap-1">
                  <Star className="size-3.5 fill-warning text-warning" aria-hidden />
                  {`${selected.ratingAvg.toFixed(1)} (${selected.ratingCount})`}
                </span>
              )}
              {selected.approx && <span>{t("approxShort")}</span>}
            </p>
          </div>
          <button type="button" onClick={() => setSelectedId(null)} className="rounded p-1 text-muted-foreground hover:bg-surface-2" aria-label={t("closeSelected")}>
            <X className="size-4" aria-hidden />
          </button>
        </Card>
      )}
    </div>
  );
}

const SpotMapInner = dynamic(() => import("./maps").then((m) => m.SpotMap), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-lg border border-border bg-surface-2" />,
});

/** Mapa jednej miejscówki (ładowana tylko w przeglądarce). */
export function SpotMapLazy({ spot, className }: { spot: MapSpot; className?: string }) {
  return <SpotMapInner spot={spot} className={className} />;
}
