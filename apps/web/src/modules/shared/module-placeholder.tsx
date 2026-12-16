import type { Locale } from "@fpv/i18n";
import { Construction } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getModule } from "@/modules/registry";
import type { ModuleId } from "@/modules/types";

/**
 * Uczciwa strona dla modułu, który nie jest jeszcze zbudowany: bez atrap formularzy
 * i przycisków, z informacją, w którym etapie moduł powstanie.
 */
export async function ModulePlaceholderPage({ id, params }: { id: ModuleId; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations();
  const mod = getModule(id);
  const Icon = mod.icon;

  return (
    <div className="animate-fade-up space-y-6">
      <header className="flex items-start gap-4">
        <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
          <Icon className="size-6" aria-hidden />
        </div>
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t(`modules.${id}.title`)}</h1>
          <p className="text-muted-foreground">{t(`modules.${id}.description`)}</p>
        </div>
      </header>
      <Card className="flex flex-col items-start gap-4 p-6 md:flex-row md:items-center">
        <Construction className="size-8 shrink-0 text-warning" aria-hidden />
        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">{t("moduleStatus.inProgress")}</h2>
            <Badge variant="warning">{t("moduleStatus.plannedStage", { stage: mod.stage })}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{t("moduleStatus.explanation")}</p>
        </div>
        <Button asChild variant="secondary">
          <Link href="/">{t("moduleStatus.backToDashboard")}</Link>
        </Button>
      </Card>
    </div>
  );
}

export function placeholderMetadata(id: ModuleId) {
  return async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
    const { locale } = await params;
    const t = await getTranslations({ locale: locale as Locale, namespace: "modules" });
    return { title: t(`${id}.title`), description: t(`${id}.description`) };
  };
}
