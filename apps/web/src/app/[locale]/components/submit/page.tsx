import { parseSpecFields } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import { categoryName, listCategories, listMyComponentSubmissions } from "@fpv/db";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link, redirect } from "@/i18n/navigation";
import { SectionMessages } from "@/i18n/section-messages";
import { getCurrentUser } from "@/lib/supabase/server";
import { PartThumb } from "@/modules/catalog/part-thumb";
import { DeleteSubmissionButton, SubmitComponentForm } from "@/modules/catalog/submit-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catalog.submit");
  return { title: t("title"), robots: { index: false } };
}

export default async function Page({ params }: PageProps<"/[locale]/components/submit">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) {
    return redirect({ href: { pathname: "/auth/login", query: { next: "/components/submit" } }, locale: locale as Locale });
  }
  const t = await getTranslations("catalog.submit");
  const [categories, mine] = await Promise.all([listCategories(supabase), listMyComponentSubmissions(supabase, user.id)]);
  const options = categories.map((c) => ({ id: c.id, name: categoryName(c, locale), fields: parseSpecFields(c.spec_fields) }));

  return (
    <div className="animate-fade-up mx-auto max-w-3xl space-y-6">
      <Link href="/components" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </header>
      <Alert variant="info">
        <ul className="list-disc space-y-1 pl-4">
          {(t.raw("rules") as string[]).map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </Alert>
      <Card>
        <CardContent className="pt-5">
          {/* Formularz dzieli etykiety pól z panelem admina. */}
          <SectionMessages namespace="admin">
            <SubmitComponentForm categories={options} />
          </SectionMessages>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("mine")}</CardTitle>
        </CardHeader>
        <CardContent>
          {mine.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("mineEmpty")}</p>
          ) : (
            <ul className="divide-y divide-border" data-testid="my-submissions">
              {mine.map((c) => (
                <li key={c.id} className="flex flex-wrap items-start gap-3 py-3" data-testid="my-submission">
                  <PartThumb part={c} size="sm" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/components/${c.id}`} className="font-medium hover:text-accent">
                        {c.name}
                      </Link>
                      <Badge variant={c.status === "rejected" ? "danger" : "warning"} data-testid="my-submission-status">
                        {t(`status.${c.status as "pending" | "rejected"}`)}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {c.manufacturer} · {categoryName(c.category, locale)}
                    </p>
                    {c.source_url && (
                      <a href={c.source_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex max-w-full items-center gap-1 break-all text-xs text-accent hover:underline">
                        <ExternalLink className="size-3 shrink-0" aria-hidden />
                        {c.source_url}
                      </a>
                    )}
                    {c.status === "rejected" && c.rejection_reason && (
                      <p className="text-xs text-muted-foreground">{t("rejectedReason", { reason: c.rejection_reason })}</p>
                    )}
                  </div>
                  <DeleteSubmissionButton componentId={c.id} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
