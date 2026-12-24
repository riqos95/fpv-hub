import { categoryName } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import { Search } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { withSeo } from "@/lib/seo";
import { BackupNotice } from "@/modules/backup/notice";
import { snapshotCategories, snapshotComponents } from "@/modules/backup/snapshot";
import { ComponentCard } from "@/modules/catalog/component-card";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catalog");
  return withSeo("components", { title: t("title"), description: t("subtitle") });
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 80) : "");

export default async function Page({ params, searchParams }: PageProps<"/[locale]/backup/components">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("catalog");
  const tb = await getTranslations("backup");
  const sp = await searchParams;
  const q = one(sp.q);
  const category = one(sp.category);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = snapshotComponents.filter(
    (c) => (!category || c.category?.slug === category) && words.every((w) => `${c.name} ${c.manufacturer}`.toLowerCase().includes(w)),
  );
  return (
    <div className="animate-fade-up space-y-6">
      <BackupNotice />
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
      <form method="get" action={`/${locale}/components`} className="flex flex-wrap gap-2" role="search">
        <Input name="q" type="search" defaultValue={q} aria-label={tb("search")} placeholder={tb("search")} className="min-w-0 flex-1 basis-48" />
        <Select name="category" defaultValue={category} aria-label={t("category")} className="min-w-0 flex-1 basis-40">
          <option value="">{tb("allCategories")}</option>
          {snapshotCategories.map((c) => (
            <option key={c.id} value={c.slug}>
              {categoryName(c, locale)}
            </option>
          ))}
        </Select>
        <Button type="submit">
          <Search aria-hidden />
          {tb("searchButton")}
        </Button>
      </form>
      {found.length === 0 ? (
        <p className="text-sm text-muted-foreground">{tb("nothing")}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {found.map((c) => (
            <li key={c.id}>
              <ComponentCard component={c} showCompare={false} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
