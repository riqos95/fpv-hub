import { categoryName } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { canonical } from "@/lib/seo";
import { BackupNotice } from "@/modules/backup/notice";
import { snapshotComponents } from "@/modules/backup/snapshot";
import { formatPln } from "@/modules/builds/format";
import { SpecRow } from "@/modules/builds/ui";
import { specLines } from "@/modules/catalog/spec-lines";

export const dynamic = "force-dynamic";

const find = (id: string) => snapshotComponents.find((c) => c.id === id.toLowerCase());

export async function generateMetadata({ params }: PageProps<"/[locale]/backup/components/[id]">): Promise<Metadata> {
  const c = find((await params).id);
  return c ? { title: `${c.name} (${c.manufacturer})`, ...(await canonical(`/components/${c.id}`)) } : {};
}

export default async function Page({ params }: PageProps<"/[locale]/backup/components/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("catalog");
  const c = find(id);
  if (!c) notFound();
  const price = formatPln(c.price_pln, locale);
  const buildPrice = c.build_price ? formatPln(c.build_price.median, locale) : null;
  const specs = specLines(c.category?.spec_fields, c.specs, locale, { yes: t("yes"), no: t("no") });
  return (
    <div className="animate-fade-up mx-auto max-w-3xl space-y-6">
      <BackupNotice />
      <Link href="/components" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{c.name}</h1>
        <p className="text-sm text-muted-foreground">{c.manufacturer}</p>
      </div>
      {c.is_demo && <Alert variant="warning">{t("demoNote")}</Alert>}
      {c.from_build && !c.verified && <Alert>{t("fromBuildNote")}</Alert>}
      <Card>
        <dl className="divide-y divide-border">
          <SpecRow label={t("price")}>
            {price ? t("priceValue", { value: price }) : buildPrice ? t("priceFromBuilds", { value: buildPrice }) : t("noPrice")}
          </SpecRow>
          <SpecRow label={t("category")}>{categoryName(c.category, locale) || "–"}</SpecRow>
          {specs.map((s) => (
            <SpecRow key={s.key} label={s.label}>
              {s.value}
            </SpecRow>
          ))}
        </dl>
        {c.source_url && (
          <a href={c.source_url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-2 border-t border-border px-4 py-3 text-sm font-medium text-accent hover:underline">
            <ExternalLink className="size-4 shrink-0" aria-hidden />
            {t("sourceLink")}
          </a>
        )}
      </Card>
      {(c.description || c.compatibility) && (
        <Card className="space-y-3 p-5 text-sm whitespace-pre-line break-words">
          {c.description && <p>{c.description}</p>}
          {c.compatibility && <p>{c.compatibility}</p>}
        </Card>
      )}
      <p className="text-xs text-muted-foreground">{t("disclaimer")}</p>
    </div>
  );
}
