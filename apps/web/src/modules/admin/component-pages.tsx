import { parseSpecFields, partDataFromBuilds } from "@fpv/core";
import { categoryName, type ComponentDetail, listCategories, listPartUses } from "@fpv/db";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { PhotoManager } from "@/modules/catalog/photo-field";
import { ComponentForm } from "./forms";
import { PartUses } from "./part-data";
import type { AdminContext } from "./server";
import { AdminHeader } from "./ui";

/** Formularz komponentu katalogu (tylko owner z MFA; zapis i tak sprawdza RLS). */
export async function ComponentEditPage({ ctx, component }: { ctx: NonNullable<AdminContext["supabase"]>; component: ComponentDetail | null }) {
  const t = await getTranslations("admin.components");
  const locale = await getLocale();
  const categories = (await listCategories(ctx)).map((c) => ({ id: c.id, name: categoryName(c, locale), fields: parseSpecFields(c.spec_fields) }));
  const specs = Object.fromEntries(
    Object.entries((component?.specs as Record<string, unknown> | null) ?? {}).map(([k, v]) => [k, v === null || v === undefined ? "" : String(v)]),
  );
  // Część z buildu, jeszcze niesprawdzona: puste pola wypełniamy tym, co podali autorzy buildów (zapis dopiero po kliknięciu).
  const uses = component?.from_build && !component.verified ? await listPartUses(ctx, component.id) : [];
  const given = component && uses.length ? partDataFromBuilds(component.name, component.category?.slug, uses) : null;
  const price = component?.price_pln ?? given?.pricePln ?? null;
  return (
    <>
      <Link href="/admin/components" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <AdminHeader title={component ? t("editTitle", { name: component.name }) : t("newTitle")} description={t("formDescription")} />
      {uses.length > 0 && (
        <Alert data-testid="part-prefill">
          <span className="font-medium">{t("prefilled")}</span>
          <PartUses uses={uses} />
        </Alert>
      )}
      <Card className="p-5">
        <ComponentForm
          categories={categories}
          initial={{
            id: component?.id ?? null,
            categoryId: component?.category?.id ?? "",
            name: component?.name ?? "",
            manufacturer: component?.manufacturer ?? "",
            pricePln: price === null ? "" : String(price),
            description: component?.description ?? given?.description ?? "",
            compatibility: component?.compatibility ?? "",
            sourceUrl: component?.source_url ?? "",
            isDemo: component?.is_demo ?? false,
            verified: component?.verified ?? false,
            specs: { ...given?.specs, ...specs },
          }}
        />
      </Card>
      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">{t("photoTitle")}</h2>
        {component ? (
          <PhotoManager componentId={component.id} part={component} />
        ) : (
          <p className="text-sm text-muted-foreground">{t("photoAfterSave")}</p>
        )}
      </Card>
    </>
  );
}
