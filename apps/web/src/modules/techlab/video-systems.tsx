import { VIDEO_ASPECTS, VIDEO_SYSTEM_IDS, VIDEO_SYSTEM_TRAITS } from "@fpv/core";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Assumptions } from "./parts";

const NOTE_ASPECTS = new Set(["degradation", "recording", "ecosystem"]);

/** Porównanie opisowe (bez obliczeń): dane orientacyjne, oznaczone do weryfikacji. */
export function VideoSystemsTable() {
  const t = useTranslations("techlab");
  const tAll = useTranslations();
  return (
    <section id="video_systems" className="scroll-mt-20 space-y-4 rounded-xl border border-border bg-surface p-5" data-testid="calc-video_systems">
      <header className="space-y-1">
        <h2 className="text-base font-semibold tracking-tight">{t("calculators.video_systems")}</h2>
        <p className="text-sm text-muted-foreground">{t("descriptions.video_systems")}</p>
      </header>
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="warning">{tAll("builds.demo")}</Badge>
        {t("video.intro")}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm" data-testid="video-table">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="p-2 text-left text-xs font-medium text-muted-foreground">
                {t("video.aspect")}
              </th>
              {VIDEO_SYSTEM_IDS.map((s) => (
                <th key={s} scope="col" className="p-2 text-left font-semibold">
                  {tAll(`domain.video.${s}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {VIDEO_ASPECTS.map((a) => (
              <tr key={a} className="border-b border-border last:border-0 align-top">
                <th scope="row" className="p-2 text-left text-xs font-medium text-muted-foreground">
                  {t(`video.aspects.${a}`)}
                </th>
                {VIDEO_SYSTEM_IDS.map((s) => {
                  const traits = VIDEO_SYSTEM_TRAITS[s];
                  let text: string;
                  if (a === "signal") text = t(`video.signal.${traits.digital ? "digital" : "analog"}`);
                  else if (NOTE_ASPECTS.has(a)) text = t(`video.notes.${s}.${a as "degradation"}`);
                  else {
                    const level = traits[a];
                    text = level ? t(`video.levels.${level}`) : "–";
                  }
                  return (
                    <td key={s} className="p-2">
                      {text}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Assumptions items={[t("video.a1"), t("video.a2"), t("video.a3")]} />
    </section>
  );
}
