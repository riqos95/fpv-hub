import { headers } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";

/** Dzień odnowienia limitu Supabase. Po tej dacie komunikat nie podaje terminu. */
const QUOTA_RESET = new Date("2027-01-16T12:00:00Z");

/** Zdanie o powrocie: datę podajemy tylko przy wstrzymaniu po limicie, bo tylko wtedy ją znamy. */
export async function returnText() {
  const t = await getTranslations("backup");
  const quota = (await headers()).get("x-fpv-outage") === "quota";
  if (!quota || new Date() > QUOTA_RESET) return t("returnSoon");
  return t("returnBy", { date: QUOTA_RESET.toLocaleDateString(await getLocale(), { day: "numeric", month: "long" }) });
}

export async function BackupNotice() {
  const t = await getTranslations("backup");
  return (
    <Alert variant="warning" data-testid="backup-notice">
      <p className="font-medium">{t("notice")}</p>
      <p className="mt-1">{await returnText()}</p>
    </Alert>
  );
}
