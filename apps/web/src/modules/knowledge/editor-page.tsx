import type { ArticleDetail } from "@fpv/db";
import { listArticleCategories } from "@fpv/db";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { categoryName } from "./article-card";
import { ArticleEditor } from "./editor";
import type { getEditorContext } from "./server";

type Ctx = Awaited<ReturnType<typeof getEditorContext>>;

/**
 * Edytor artykułu. Wymaga roli i sesji z MFA (aal2); bez MFA pokazujemy, jak ją potwierdzić,
 * zamiast formularza, którego zapis i tak odrzuciłaby baza.
 */
export async function ArticleEditorPage({
  article,
  ctx,
  supabaseUrl,
  path,
}: {
  article: ArticleDetail | null;
  ctx: Ctx;
  supabaseUrl: string;
  path: string;
}) {
  const t = await getTranslations("knowledge");
  const locale = await getLocale();
  const back = article ? `/knowledge/${article.slug}` : "/knowledge";
  const header = (
    <>
      <Link href={back} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{article ? t("editor.titleEdit") : t("editor.titleNew")}</h1>
    </>
  );

  if (!ctx.aal2) {
    return (
      <div className="animate-fade-up mx-auto max-w-2xl space-y-5">
        {header}
        <Alert variant="warning" data-testid="article-mfa-required">
          <p className="font-medium">{t("editor.mfaTitle")}</p>
          <p className="mt-1">{t("editor.mfaBody")}</p>
        </Alert>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={{ pathname: "/auth/mfa", query: { next: path } }}>
              <ShieldCheck aria-hidden />
              {t("editor.mfaConfirm")}
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/settings/security">{t("editor.mfaSetup")}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const categories = (await listArticleCategories(ctx.supabase!)).map((c) => ({ id: c.id, name: categoryName(c, locale) }));
  return (
    <div className="animate-fade-up mx-auto max-w-6xl space-y-5">
      {header}
      <p className="text-sm text-muted-foreground">{t("editor.intro")}</p>
      <ArticleEditor
        supabaseUrl={supabaseUrl}
        categories={categories}
        initial={
          article
            ? {
                id: article.id,
                title: article.title,
                slug: article.slug,
                categoryId: article.category_id,
                level: article.level,
                excerpt: article.excerpt ?? "",
                body: article.body,
                published: !!article.published_at,
              }
            : { id: null, title: "", slug: "", categoryId: "", level: "beginner", excerpt: "", body: "", published: false }
        }
      />
    </div>
  );
}
