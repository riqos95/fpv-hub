import {
  ArrowRight,
  Ban,
  ListChecks,
  CheckSquare,
  ExternalLink,
  MapPinned,
  ShieldCheck,
  Ruler,
  Plane,
  GraduationCap,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { RegulationsWarning } from "@/modules/knowledge/article-page";
import { ShareButton } from "@/modules/shared/share-button";
import { PrintButton } from "./print-button";

/**
 * Ściąga pilota: przepisy w pigułce. Treść w plikach tłumaczeń (namespace `cheatsheet`),
 * stan prawny opisany w `asOf`. Strona statyczna, działa bez bazy danych.
 */

const SECTIONS = [
  "limits",
  "fpv",
  "subcategories",
  "zones",
  "duties",
  "never",
  "checklist",
  "sources",
] as const;
const LIMITS = [
  "height",
  "mass",
  "a2",
  "a3",
  "age",
  "vlos",
  "insurance",
  "exam",
] as const;
const SUBCATEGORIES = ["a1", "a2", "a3"] as const;
const ZONES = [
  { key: "p", tone: "border-danger/50 bg-danger/10 text-danger" },
  { key: "r", tone: "border-warning/50 bg-warning/10 text-warning" },
  { key: "airport", tone: "border-warning/50 bg-warning/10 text-warning" },
  { key: "t", tone: "border-accent/50 bg-accent-soft text-accent" },
  { key: "i", tone: "border-success/50 bg-success/10 text-success" },
  { key: "temp", tone: "border-border bg-surface-2 text-muted-foreground" },
] as const;
const DUTIES = [
  "register",
  "number",
  "a1a3",
  "a2",
  "insurance",
  "observer",
  "checkin",
  "documents",
] as const;
const SOURCES = [
  { key: "drony", href: "https://drony.gov.pl" },
  {
    key: "ulc",
    href: "https://ulc.gov.pl/_download/Drony/Wdra%C5%BCanie_przepis%C3%B3w_UE/kategoria_otwarta.pdf",
  },
  { key: "pansa", href: "https://dronemap.pansa.pl" },
  {
    key: "easa",
    href: "https://www.easa.europa.eu/en/the-agency/faqs/i-am-drone-racing-andor-flying-drones-goggles-fpv-open-category",
  },
] as const;

function Section({
  id,
  title,
  icon,
  children,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-24 space-y-3 break-inside-avoid-page"
    >
      <h2
        id={`${id}-title`}
        className="flex items-center gap-2 text-lg font-semibold tracking-tight md:text-xl"
      >
        <span className="text-accent">{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function BulletList({
  items,
  className,
}: {
  items: string[];
  className?: string;
}) {
  return (
    <ul className={cn("list-disc space-y-1 pl-5 text-sm", className)}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export async function CheatsheetPage() {
  const t = await getTranslations("cheatsheet");
  const tChecklist = await getTranslations("checklist");
  const tQuiz = await getTranslations("quiz");
  // Listy w tłumaczeniach są tablicami tekstów (t.raw zwraca je bez formatowania ICU).
  const list = (key: Parameters<typeof t.raw>[0]) => t.raw(key) as string[];

  return (
    <div
      className="animate-fade-up mx-auto max-w-5xl space-y-8 print:max-w-none print:space-y-5"
      data-testid="cheatsheet"
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            {t("title")}
          </h1>
          <p className="text-muted-foreground">{t("subtitle")}</p>
          <p
            className="text-xs font-medium text-accent"
            data-testid="cheatsheet-as-of"
          >
            {t("asOf")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ShareButton title={t("title")} size="default" />
          <PrintButton label={t("print")} />
        </div>
      </header>

      <RegulationsWarning />

      <Link
        href="/quiz"
        className="flex items-center gap-3 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm font-semibold transition-colors hover:border-accent print:hidden"
        data-testid="cheatsheet-quiz-link"
      >
        <GraduationCap className="size-5 text-accent" aria-hidden />
        <span className="flex-1">{tQuiz("cta")}</span>
        <ArrowRight className="size-4 text-accent" aria-hidden />
      </Link>

      <nav
        aria-label={t("toc")}
        className="flex flex-wrap gap-2 print:hidden"
        data-testid="cheatsheet-toc"
      >
        {SECTIONS.map((s) => (
          <a
            key={s}
            href={`#${s}`}
            className="rounded-full border border-border bg-surface/80 px-3 py-1.5 text-sm transition-colors hover:border-accent/60 hover:text-accent"
          >
            {t(`jump.${s}`)}
          </a>
        ))}
      </nav>

      <Section
        id="limits"
        title={t("limits.title")}
        icon={<Ruler className="size-5" aria-hidden />}
      >
        <ul
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4"
          data-testid="cheatsheet-limits"
        >
          {LIMITS.map((k) => (
            <li key={k}>
              <Card className="h-full space-y-1 p-4">
                <p className="text-2xl font-bold tracking-tight text-accent">
                  {t(`limits.items.${k}.value`)}
                </p>
                <p className="text-sm font-medium">
                  {t(`limits.items.${k}.label`)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t(`limits.items.${k}.note`)}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="fpv"
        title={t("fpv.title")}
        icon={<Plane className="size-5" aria-hidden />}
      >
        <Card className="space-y-4 p-5">
          <p className="text-sm text-muted-foreground">{t("fpv.intro")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["under", "over"] as const).map((k) => (
              <div
                key={k}
                className="rounded-lg border border-border bg-surface-2/60 p-4"
              >
                <p className="font-semibold">{t(`fpv.${k}.title`)}</p>
                <p className="mt-1 text-sm">{t(`fpv.${k}.body`)}</p>
              </div>
            ))}
          </div>
          <p className="text-sm font-medium">{t("fpv.note")}</p>
        </Card>
      </Section>

      <Section
        id="subcategories"
        title={t("subcategories.title")}
        icon={<ShieldCheck className="size-5" aria-hidden />}
      >
        <div
          className="grid gap-3 lg:grid-cols-3 print:grid-cols-3"
          data-testid="cheatsheet-subcategories"
        >
          {SUBCATEGORIES.map((k) => (
            <Card
              key={k}
              className="space-y-3 p-5"
              data-testid={`cheatsheet-${k}`}
            >
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-bold text-accent">
                  {t(`subcategories.${k}.name`)}
                </span>
                <span className="text-sm font-medium">
                  {t(`subcategories.${k}.tagline`)}
                </span>
              </div>
              {(["drones", "rules", "license"] as const).map((part) => (
                <div key={part} className="space-y-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t(`subcategories.${part}`)}
                  </h3>
                  <BulletList items={list(`subcategories.${k}.${part}`)} />
                </div>
              ))}
            </Card>
          ))}
        </div>
      </Section>

      <Section
        id="zones"
        title={t("zones.title")}
        icon={<MapPinned className="size-5" aria-hidden />}
      >
        <p className="text-sm text-muted-foreground">{t("zones.intro")}</p>
        <ul
          className="grid gap-3 sm:grid-cols-2"
          data-testid="cheatsheet-zones"
        >
          {ZONES.map(({ key, tone }) => (
            <li key={key}>
              <Card className="flex h-full gap-3 p-4">
                <span
                  className={cn(
                    "h-fit shrink-0 rounded-md border px-2 py-1 text-xs font-bold whitespace-nowrap",
                    tone,
                  )}
                >
                  {t(`zones.items.${key}.code`)}
                </span>
                <div>
                  <p className="font-semibold">
                    {t(`zones.items.${key}.name`)}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t(`zones.items.${key}.body`)}
                  </p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
        <Alert variant="info">{t("zones.dronetower")}</Alert>
      </Section>

      <Section
        id="duties"
        title={t("duties.title")}
        icon={<CheckSquare className="size-5" aria-hidden />}
      >
        <ul className="grid gap-3 sm:grid-cols-2">
          {DUTIES.map((k) => (
            <li key={k}>
              <Card className="h-full p-4">
                <p className="font-semibold">{t(`duties.items.${k}.title`)}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(`duties.items.${k}.body`)}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="never"
        title={t("never.title")}
        icon={<Ban className="size-5" aria-hidden />}
      >
        <Card className="border-danger/30 p-5">
          <ul className="space-y-2 text-sm" data-testid="cheatsheet-never">
            {list("never.items").map((item) => (
              <li key={item} className="flex gap-2">
                <Ban
                  className="mt-0.5 size-4 shrink-0 text-danger"
                  aria-hidden
                />
                {item}
              </li>
            ))}
          </ul>
        </Card>
      </Section>

      <Section
        id="checklist"
        title={t("checklist.title")}
        icon={<CheckSquare className="size-5" aria-hidden />}
      >
        <Card className="space-y-3 p-5">
          <ul className="space-y-2 text-sm">
            {list("checklist.items").map((item) => (
              <li key={item} className="flex gap-2">
                <span
                  aria-hidden
                  className="mt-0.5 size-4 shrink-0 rounded border border-accent/70"
                />
                {item}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
            <Button asChild>
              <Link href="/checklist" data-testid="checklist-link">
                <ListChecks aria-hidden />
                {tChecklist("cheatsheetLink")}
              </Link>
            </Button>
            <Link
              href="/knowledge/bezpieczenstwo-przed-lotem"
              className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline print:hidden"
            >
              {t("checklist.more")}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </Card>
      </Section>

      <Section
        id="sources"
        title={t("sources.title")}
        icon={<ExternalLink className="size-5" aria-hidden />}
      >
        <Card className="space-y-3 p-5">
          <p className="text-sm text-muted-foreground">{t("sources.intro")}</p>
          <ul className="space-y-2 text-sm" data-testid="cheatsheet-sources">
            {SOURCES.map(({ key, href }) => (
              <li key={key}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-accent hover:underline"
                >
                  {t(`sources.links.${key}`)}
                  <ExternalLink className="size-3.5" aria-hidden />
                </a>
                <span className="hidden text-xs text-muted-foreground print:inline">{` (${href})`}</span>
              </li>
            ))}
          </ul>
          <Link
            href="/knowledge/przepisy-od-czego-zaczac"
            className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline print:hidden"
          >
            {t("sources.article")}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Card>
      </Section>
    </div>
  );
}
