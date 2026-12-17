import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Quiz } from "./quiz";

export async function QuizPage() {
  const t = await getTranslations("quiz");
  return (
    <div className="animate-fade-up mx-auto max-w-4xl space-y-6" data-testid="quiz-page">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
      </header>
      <Alert variant="warning" data-testid="quiz-disclaimer">
        {t("disclaimer")}
      </Alert>
      <Quiz />
    </div>
  );
}
