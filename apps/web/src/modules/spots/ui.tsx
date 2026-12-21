import type { SpotSummary } from "@fpv/db";
import { SPOT_MEDIA_BUCKET, publicStorageUrl } from "@fpv/db";
import { MapPin, MessageSquare, Star, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

/** Zastrzeżenie o legalności lotów: zawsze widoczne przy mapie i miejscówkach. */
export async function LegalDisclaimer() {
  const t = await getTranslations("spots.disclaimer");
  return (
    <Alert variant="warning" data-testid="spots-disclaimer">
      <p className="font-medium">{t("title")}</p>
      <p className="mt-1">{t("body")}</p>
    </Alert>
  );
}

export function AccessBadge({ access }: { access: string }) {
  const t = useTranslations("spots.access");
  const variant = access === "restricted" ? "warning" : access === "public" ? "default" : "muted";
  return (
    <Badge variant={variant}>
      {access === "restricted" && <TriangleAlert className="mr-1 size-3" aria-hidden />}
      {t(access as "public")}
    </Badge>
  );
}

export function SpotCard({ spot, supabaseUrl, priority = false }: { spot: SpotSummary; supabaseUrl: string; priority?: boolean }) {
  const t = useTranslations("spots");
  const cover = spot.media[0];
  return (
    <Card className="h-full overflow-hidden transition-colors hover:border-accent/40">
      <Link prefetch={false} href={`/spots/${spot.id}`} className="flex h-full flex-col" data-testid="spot-card">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- pliki z Supabase Storage
          <img src={publicStorageUrl(supabaseUrl, SPOT_MEDIA_BUCKET, cover.thumb_path ?? cover.path)} alt="" loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} decoding="async" className="aspect-[16/9] w-full object-cover" />
        ) : (
          <span className="grid aspect-[16/9] w-full place-items-center bg-surface-2 text-muted-foreground">
            <MapPin className="size-8" aria-hidden />
          </span>
        )}
        <span className="flex flex-1 flex-col gap-2 p-4">
          <span className="flex flex-wrap gap-1.5">
            <Badge variant="muted">{t(`terrain.${spot.terrain as "field"}`)}</Badge>
            <AccessBadge access={spot.access} />
            {spot.hidden_at && <Badge variant="warning">{t("hiddenBadge")}</Badge>}
          </span>
          <span className="font-semibold leading-snug">{spot.name}</span>
          <span className="mt-auto flex items-center gap-3 text-xs text-muted-foreground">
            {spot.rating_avg !== null ? (
              <span className="inline-flex items-center gap-1">
                <Star className="size-3.5 fill-warning text-warning" aria-hidden />
                {`${Number(spot.rating_avg).toFixed(1)} (${spot.rating_count})`}
              </span>
            ) : (
              <span>{t("noRating")}</span>
            )}
            {spot.comment_count > 0 && (
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="size-3.5" aria-hidden />
                {spot.comment_count}
              </span>
            )}
            {spot.hide_exact && <span>{t("approxShort")}</span>}
          </span>
        </span>
      </Link>
    </Card>
  );
}
