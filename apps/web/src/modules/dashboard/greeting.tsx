"use client";

import { useTranslations } from "next-intl";
import { useSession } from "@/lib/session";

/**
 * Powitanie na stronie głównej. Strona jest generowana statycznie (ISR), więc imię
 * zalogowanej osoby dopisujemy dopiero w przeglądarce, z sesji.
 */
export function Greeting() {
  const t = useTranslations("dashboard");
  const { user } = useSession();
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight md:text-4xl" data-testid="dashboard-greeting">
        {user ? t("greeting", { name: user.name }) : t("welcomeTitle")}
      </h1>
      <p className="text-muted-foreground md:text-lg">{user ? t("greetingText") : t("welcomeText")}</p>
    </>
  );
}
