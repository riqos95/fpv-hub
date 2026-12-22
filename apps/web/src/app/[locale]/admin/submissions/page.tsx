import type { Locale } from "@fpv/i18n";
import { categoryName, listPendingComponents, listUnverifiedBuildParts } from "@fpv/db";
import { ExternalLink } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { BuildPartControls, SubmissionControls } from "@/modules/admin/controls";
import { PartSearch, PartUses } from "@/modules/admin/part-data";
import { requireAdmin } from "@/modules/admin/server";
import { AdminHeader, Empty, formatDateTime } from "@/modules/admin/ui";
import { PartThumb } from "@/modules/catalog/part-thumb";
import { specLines } from "@/modules/catalog/spec-lines";

/** Kolejka zgłoszonych części (moderator i owner z MFA). Odczyt i decyzję sprawdza baza. */
export default async function Page({ params }: PageProps<"/[locale]/admin/submissions">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin/submissions");
  if (!ctx) return null;
  const t = await getTranslations("admin.submissions");
  const tc = await getTranslations("catalog");
  const tb = await getTranslations("admin.buildParts");
  const [items, buildParts] = await Promise.all([listPendingComponents(ctx.supabase), listUnverifiedBuildParts(ctx.supabase)]);
  const nf = new Intl.NumberFormat(locale, { style: "currency", currency: "PLN" });
  const labels = { yes: tc("yes"), no: tc("no") };

  return (
    <>
      <AdminHeader title={t("title")} description={t("description")} />
      {items.length === 0 ? (
        <Empty>{t("empty")}</Empty>
      ) : (
        <ul className="space-y-3" data-testid="submission-list">
          {items.map((c) => {
            const lines = specLines(c.category?.spec_fields, c.specs, locale, labels);
            return (
              <li key={c.id}>
                <Card className="space-y-3 p-4" data-testid="submission-item">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="muted">{categoryName(c.category, locale)}</Badge>
                    {c.author ? (
                      <Link href={`/u/${c.author.username}`} className="hover:text-foreground">{`@${c.author.username}`}</Link>
                    ) : (
                      <span>{t("noAuthor")}</span>
                    )}
                    <span>{formatDateTime(c.created_at, locale)}</span>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-32 shrink-0">
                      <PartThumb part={c} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold">{c.name}</p>
                      <p className="text-sm text-muted-foreground">{c.manufacturer}</p>
                      {c.price_pln !== null && (
                        <p className="text-sm font-medium" data-testid="submission-price">
                          {t("price", { price: nf.format(Number(c.price_pln)) })}
                        </p>
                      )}
                      {c.image_path && <p className="mt-1 text-xs text-muted-foreground">{t("photoHint")}</p>}
                    </div>
                  </div>
                  {c.source_url && (
                    <a
                      href={c.source_url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="inline-flex max-w-full items-center gap-1.5 break-all text-sm text-accent hover:underline"
                      data-testid="submission-source"
                    >
                      <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                      {c.source_url}
                    </a>
                  )}
                  {lines.length > 0 && (
                    <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                      {lines.map((l) => (
                        <div key={l.key} className="flex gap-2">
                          <dt className="text-muted-foreground">{l.label}:</dt>
                          <dd className="font-medium">{l.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {c.description && <p className="whitespace-pre-line break-words text-sm">{c.description}</p>}
                  <p className="text-xs text-muted-foreground">{t("checkHint")}</p>
                  <PartSearch manufacturer={c.manufacturer} name={c.name} />
                  {ctx.role === "owner" && (
                    <Link href={`/admin/components/${c.id}`} className="inline-block text-sm font-medium text-accent hover:underline" data-testid="submission-edit">
                      {t("edit")}
                    </Link>
                  )}
                  <SubmissionControls componentId={c.id} />
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <section className="space-y-3 pt-4" aria-labelledby="build-parts-title">
        <div className="space-y-1">
          <h2 id="build-parts-title" className="text-lg font-semibold">
            {tb("title")}
          </h2>
          <p className="text-sm text-muted-foreground">{ctx.role === "owner" ? tb("descriptionOwner") : tb("description")}</p>
        </div>
        {buildParts.length === 0 ? (
          <Empty>{tb("empty")}</Empty>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2" data-testid="build-part-list">
            {buildParts.map((c) => (
              <li key={c.id}>
                <Card className="flex h-full gap-3 p-3" data-testid="build-part-item">
                  <div className="w-20 shrink-0">
                    <PartThumb part={c} size="sm" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="font-semibold leading-snug">
                      <Link href={`/components/${c.id}`} className="hover:text-accent">
                        {c.name}
                      </Link>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {c.manufacturer} · {categoryName(c.category, locale)}
                    </p>
                    <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                      {c.author ? (
                        <Link href={`/u/${c.author.username}`} className="hover:text-foreground">{`@${c.author.username}`}</Link>
                      ) : (
                        <span>{t("noAuthor")}</span>
                      )}
                      <span>{formatDateTime(c.created_at, locale)}</span>
                      <span data-testid="build-part-uses">{tb("uses", { count: c.uses })}</span>
                    </p>
                    <PartUses uses={c.details} />
                    <PartSearch manufacturer={c.manufacturer} name={c.name} />
                    <div className="flex flex-wrap items-center gap-2">
                      {ctx.role === "owner" && (
                        <Link href={`/admin/components/${c.id}`} className="text-sm font-medium text-accent hover:underline" data-testid="build-part-edit">
                          {tb("edit")}
                        </Link>
                      )}
                      <BuildPartControls componentId={c.id} />
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
