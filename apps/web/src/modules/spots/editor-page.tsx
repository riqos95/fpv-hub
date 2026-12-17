import { SPOT_MEDIA_BUCKET, type SpotDetail, publicStorageUrl } from "@fpv/db";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { SpotEditor } from "./spot-editor";

export async function SpotEditorPage({
  spot,
  location,
  supabaseUrl,
}: {
  spot: SpotDetail | null;
  location: { lat: number; lng: number } | null;
  supabaseUrl: string;
}) {
  const t = await getTranslations("spots");
  return (
    <div className="animate-fade-up mx-auto max-w-4xl space-y-5">
      <Link href={spot ? `/spots/${spot.id}` : "/spots"} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{spot ? t("editor.titleEdit") : t("editor.titleNew")}</h1>
      <SpotEditor
        initial={
          spot
            ? {
                id: spot.id,
                name: spot.name,
                description: spot.description ?? "",
                obstacles: spot.obstacles ?? "",
                terrain: spot.terrain,
                access: spot.access,
                hideExact: spot.hide_exact,
                location,
                media: spot.media.map((m) => ({ id: m.id, url: publicStorageUrl(supabaseUrl, SPOT_MEDIA_BUCKET, m.path) })),
              }
            : { id: null, name: "", description: "", obstacles: "", terrain: "field", access: "unknown", hideExact: true, location: null, media: [] }
        }
      />
    </div>
  );
}
