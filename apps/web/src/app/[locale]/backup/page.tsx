import type { Locale } from "@fpv/i18n";
import { BookOpen, Brain, Calculator, ClipboardCheck, Cpu, ListChecks, Wrench } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { withSeo } from "@/lib/seo";
import { returnText } from "@/modules/backup/notice";

export const dynamic = "force-dynamic";

const WORKING = [
  { key: "knowledge", href: "/knowledge", icon: BookOpen },
  { key: "components", href: "/components", icon: Cpu },
  { key: "techlab", href: "/techlab", icon: Calculator },
  { key: "cheatsheet", href: "/cheatsheet", icon: ClipboardCheck },
  { key: "checklist", href: "/checklist", icon: ListChecks },
  { key: "quiz", href: "/quiz", icon: Brain },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  return withSeo("home", {});
}

/** Przerwa techniczna: co się dzieje, że dane są bezpieczne i co nadal działa. */
export default async function Page({ params }: PageProps<"/[locale]/backup">) {
  setRequestLocale((await params).locale as Locale);
  const t = await getTranslations("backup");
  return (
    <div className="animate-fade-up mx-auto max-w-2xl space-y-6" data-testid="backup-home">
      <Card className="space-y-3 p-6 text-center">
        <Wrench className="mx-auto size-9 text-accent" aria-hidden />
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("body")}</p>
        <p className="font-medium">{await returnText()}</p>
        <p className="text-sm text-muted-foreground">{t("safe")}</p>
      </Card>
      <section className="space-y-3" aria-labelledby="backup-working">
        <h2 id="backup-working" className="text-lg font-semibold">
          {t("working")}
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {WORKING.map(({ key, href, icon: Icon }) => (
            <li key={key}>
              <Link prefetch={false} href={href} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4 font-medium hover:border-accent/40">
                <Icon className="size-5 shrink-0 text-accent" aria-hidden />
                {t(`sections.${key}`)}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
