import { BUILD_SLOTS, type BuildSlot } from "@fpv/core";
import { BUILD_MEDIA_BUCKET, type BuildDetail, publicStorageUrl } from "@fpv/db";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Link } from "@/i18n/navigation";
import { BuildEditor } from "./build-editor";
import { type EditorInitial, emptyPart } from "./editor-model";
import { toNumber } from "./format";

/** Strona edytora (nowy build albo edycja własnego). */
export async function BuildEditorPage({ build, supabaseUrl, copied }: { build: BuildDetail | null; supabaseUrl: string; copied?: boolean }) {
  const t = await getTranslations("builds");
  const initial: EditorInitial = build
    ? {
        id: build.id,
        name: build.name,
        category: build.category,
        purpose: build.purpose,
        videoSystem: build.video_system,
        controlSystem: build.control_system,
        weightG: build.weight_g ? String(build.weight_g) : "",
        description: build.description ?? "",
        published: !!build.published_at,
        parts: build.parts.map((p) => {
          const price = toNumber(p.component?.price_pln);
          return {
            key: p.id,
            slot: p.slot as BuildSlot,
            component: p.component
              ? { id: p.component.id, name: p.component.name, manufacturer: p.component.manufacturer, pricePln: price, isDemo: p.component.is_demo }
              : null,
            customName: p.component ? "" : (p.custom_name ?? ""),
            manufacturer: "",
            quantity: String(p.quantity),
            price: p.price_pln === null ? "" : String(p.price_pln),
            notes: p.notes ?? "",
          };
        }),
        media: build.media.map((m) => ({ id: m.id, url: publicStorageUrl(supabaseUrl, BUILD_MEDIA_BUCKET, m.path) })),
      }
    : {
        id: null,
        name: "",
        category: "5inch",
        purpose: "freestyle",
        videoSystem: "analog",
        controlSystem: "elrs",
        weightG: "",
        description: "",
        published: true,
        parts: (["frame", "fc", "esc", "motors", "props", "camera", "vtx", "receiver"] as const satisfies readonly BuildSlot[])
          .filter((s) => BUILD_SLOTS.includes(s))
          .map(emptyPart),
        media: [],
      };

  return (
    <div className="animate-fade-up mx-auto max-w-4xl space-y-5">
      <Link
        href={build ? `/builds/${build.id}` : "/builds"}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {build ? build.name : t("detail.back")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{build ? t("editor.titleEdit") : t("editor.titleNew")}</h1>
      {!build && (
        <p className="text-sm text-muted-foreground">
          {t("quick.offer")}{" "}
          <Link href="/builds/quick" className="font-medium text-accent hover:underline">
            {t("quick.offerLink")}
          </Link>
        </p>
      )}
      {copied && <Alert variant="success">{t("actions.copied")}</Alert>}
      <BuildEditor initial={initial} />
    </div>
  );
}
