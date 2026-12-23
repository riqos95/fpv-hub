import { withSeo } from "@/lib/seo";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { InstallNow } from "@/components/pwa/install-now";
import { Card } from "@/components/ui/card";
import { pageMeta } from "@/lib/og/meta";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("install");
  return withSeo("install", await pageMeta({ title: t("title"), description: t("subtitle"), defaultImage: true }));
}

/** Instrukcja instalacji aplikacji (PWA) na Androidzie i iPhonie — bez sklepów z aplikacjami. */
export default async function Page({ params }: PageProps<"/[locale]/install">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("install");
  const sections = [
    { id: "android", title: t("android.title"), browser: t("android.browser"), steps: t.raw("android.steps") as string[], note: null },
    { id: "ios", title: t("ios.title"), browser: t("ios.browser"), steps: t.raw("ios.steps") as string[], note: t("ios.note") },
  ];
  return (
    <div className="animate-fade-up mx-auto max-w-2xl space-y-6" data-testid="install-page">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </header>
      <InstallNow />
      {sections.map((s) => (
        <Card key={s.id} className="space-y-4 p-5 md:p-6" data-testid={`install-${s.id}`}>
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
            {s.title}
            <span className="rounded-full border border-accent/40 bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">{s.browser}</span>
          </h2>
          <ol className="space-y-3">
            {s.steps.map((step, i) => (
              <li key={step} className="flex gap-3 text-sm">
                <span className="grid size-7 shrink-0 place-items-center rounded-md bg-accent text-xs font-bold text-accent-foreground">{i + 1}</span>
                <span className="pt-1">{step}</span>
              </li>
            ))}
          </ol>
          {s.note && <p className="text-xs text-muted-foreground">{s.note}</p>}
        </Card>
      ))}
      <ul className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-3">
        {(t.raw("benefits") as string[]).map((b) => (
          <li key={b} className="rounded-lg border border-border bg-surface/70 px-3 py-2 text-center">
            {b}
          </li>
        ))}
      </ul>
    </div>
  );
}
