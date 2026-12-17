import { CHECKLIST_LIMITS } from "@fpv/core";
import { type ChecklistItem, listChecklistItems } from "@fpv/db";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/supabase/server";
import { Checklist } from "./checklist";

export async function ChecklistPage() {
  const t = await getTranslations("checklist");
  const { supabase, user } = await getCurrentUser();
  const items: ChecklistItem[] =
    supabase && user ? await listChecklistItems(supabase) : [];

  return (
    <div
      className="animate-fade-up mx-auto max-w-3xl space-y-6"
      data-testid="checklist-page"
    >
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          {t("title")}
        </h1>
        <p className="text-muted-foreground">{t("subtitle")}</p>
        <p className="text-xs text-muted-foreground">
          {t("storageNote", { hours: CHECKLIST_LIMITS.stateTtlHours })}
        </p>
      </header>
      <Checklist initialItems={items} signedIn={Boolean(user)} />
    </div>
  );
}
