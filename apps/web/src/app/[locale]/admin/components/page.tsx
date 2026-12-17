import { adminPage, adminQuery } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import { categoryName, listComponents } from "@fpv/db";
import { Pencil, Plus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/modules/admin/server";
import { AdminHeader, Empty, Pager, SearchForm } from "@/modules/admin/ui";

export default async function Page({ params, searchParams }: PageProps<"/[locale]/admin/components">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin/components", { ownerOnly: true });
  if (!ctx) return null;
  const sp = await searchParams;
  // Fraza bez znaków składni filtrów PostgREST.
  const q = adminQuery(sp.q).replace(/[%_,()\\*]/g, " ").trim();
  const page = adminPage(sp.page);
  const t = await getTranslations("admin.components");
  const { components, total } = await listComponents(ctx.supabase, { query: q || undefined, sort: "name", page, limit: 30 });
  const nf = new Intl.NumberFormat(locale, { style: "currency", currency: "PLN" });

  return (
    <>
      <AdminHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button asChild size="sm">
            <Link href="/admin/components/new" data-testid="admin-new-component">
              <Plus aria-hidden />
              {t("new")}
            </Link>
          </Button>
        }
      />
      <SearchForm query={q} hidden={{}} placeholder={t("search")} />
      <p className="text-xs text-muted-foreground">{t("total", { count: total })}</p>
      {components.length === 0 ? (
        <Empty>{t("empty")}</Empty>
      ) : (
        <ul className="space-y-2" data-testid="admin-components">
          {components.map((c) => (
            <li key={c.id}>
              <Card className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <Link href={`/components/${c.id}`} className="block truncate font-medium hover:underline">
                    {`${c.manufacturer} ${c.name}`}
                  </Link>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>{categoryName(c.category, locale)}</span>
                    {c.price_pln != null && <span>{nf.format(Number(c.price_pln))}</span>}
                    {c.is_demo && <Badge variant="warning">{t("demo")}</Badge>}
                    {c.verified && <Badge>{t("verifiedBadge")}</Badge>}
                  </div>
                </div>
                <Button asChild size="sm" variant="secondary">
                  <Link href={`/admin/components/${c.id}`}>
                    <Pencil aria-hidden />
                    {t("edit")}
                  </Link>
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Pager pathname="/admin/components" query={{ q: q || undefined }} page={page} hasMore={page * 30 < total} />
    </>
  );
}
