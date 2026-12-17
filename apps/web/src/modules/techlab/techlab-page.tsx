import { TECHLAB_CALCULATORS } from "@fpv/core";
import { useTranslations } from "next-intl";
import { Alert } from "@/components/ui/alert";
import { CostCalc, WeightCalc } from "./build-calculators";
import { BatteryCalc, FlightTimeCalc, PropulsionCalc, VtxCalc } from "./calculators";
import { VideoSystemsTable } from "./video-systems";

export function TechlabPage() {
  const t = useTranslations("techlab");
  return (
    <div className="animate-fade-up space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </header>
      <Alert variant="warning" data-testid="techlab-disclaimer">
        {t("disclaimer")}
      </Alert>
      <nav aria-label={t("nav")} className="flex flex-wrap gap-2">
        {TECHLAB_CALCULATORS.map((c) => (
          <a key={c} href={`#${c}`} className="rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground">
            {t(`calculators.${c}`)}
          </a>
        ))}
      </nav>
      <div className="grid gap-6 xl:grid-cols-2">
        <FlightTimeCalc />
        <BatteryCalc />
        <WeightCalc />
        <PropulsionCalc />
        <CostCalc />
        <VtxCalc />
      </div>
      <VideoSystemsTable />
    </div>
  );
}
