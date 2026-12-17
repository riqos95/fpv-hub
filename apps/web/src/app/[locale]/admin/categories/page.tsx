import type { Locale } from "@fpv/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { CategoryForm } from "@/modules/admin/forms";
import { requireAdmin } from "@/modules/admin/server";
import { AdminHeader } from "@/modules/admin/ui";

/** Kategorie komponentów i artykułów (tylko owner z MFA). Usunięcie kategorii w użyciu blokuje baza. */
export default async function Page({ params }: PageProps<"/[locale]/admin/categories">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin/categories", { ownerOnly: true });
  if (!ctx) return null;
  const t = await getTranslations("admin.categories");
  const [components, articles] = await Promise.all([
    ctx.supabase.from("component_categories").select("id, slug, name_pl, name_en, icon, spec_fields, position, is_active").order("position").order("slug"),
    ctx.supabase.from("article_categories").select("id, slug, name_pl, name_en, position, is_active").order("position").order("slug"),
  ]);
  if (components.error) throw components.error;
  if (articles.error) throw articles.error;
  const name = (c: { name_pl: string; name_en: string }) => (locale === "en" ? c.name_en : c.name_pl);

  return (
    <>
      <AdminHeader title={t("title")} description={t("description")} />
      <section className="space-y-3" data-testid="component-categories">
        <h3 className="font-semibold">{t("components")}</h3>
        <ul className="space-y-2">
          {(components.data ?? []).map((c) => (
            <li key={c.id}>
              <Card className="p-3">
                <details>
                  <summary className="cursor-pointer text-sm font-medium">
                    {name(c)} <span className="font-mono text-xs text-muted-foreground">{c.slug}</span>
                    {!c.is_active && <span className="ml-2 text-xs text-warning">{t("inactive")}</span>}
                  </summary>
                  <div className="mt-3">
                    <CategoryForm
                      kind="component"
                      initial={{
                        id: c.id,
                        slug: c.slug,
                        namePl: c.name_pl,
                        nameEn: c.name_en,
                        position: c.position,
                        isActive: c.is_active,
                        icon: c.icon ?? "",
                        specFields: JSON.stringify(c.spec_fields, null, 2),
                      }}
                    />
                  </div>
                </details>
              </Card>
            </li>
          ))}
        </ul>
        <Card className="space-y-3 p-4">
          <h4 className="text-sm font-semibold">{t("newComponent")}</h4>
          <CategoryForm kind="component" initial={{ id: null, slug: "", namePl: "", nameEn: "", position: 100, isActive: true, icon: "", specFields: "[]" }} />
        </Card>
      </section>
      <section className="space-y-3" data-testid="article-categories">
        <h3 className="font-semibold">{t("articles")}</h3>
        <ul className="space-y-2">
          {(articles.data ?? []).map((c) => (
            <li key={c.id}>
              <Card className="p-3">
                <details>
                  <summary className="cursor-pointer text-sm font-medium">
                    {name(c)} <span className="font-mono text-xs text-muted-foreground">{c.slug}</span>
                    {!c.is_active && <span className="ml-2 text-xs text-warning">{t("inactive")}</span>}
                  </summary>
                  <div className="mt-3">
                    <CategoryForm kind="article" initial={{ id: c.id, slug: c.slug, namePl: c.name_pl, nameEn: c.name_en, position: c.position, isActive: c.is_active }} />
                  </div>
                </details>
              </Card>
            </li>
          ))}
        </ul>
        <Card className="space-y-3 p-4">
          <h4 className="text-sm font-semibold">{t("newArticle")}</h4>
          <CategoryForm kind="article" initial={{ id: null, slug: "", namePl: "", nameEn: "", position: 100, isActive: true }} />
        </Card>
      </section>
    </>
  );
}
