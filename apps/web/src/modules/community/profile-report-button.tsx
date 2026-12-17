"use client";

import { Flag } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ReportDialog } from "./report-dialog";

export function ProfileReportButton({ profileId }: { profileId: string }) {
  const t = useTranslations("community.actions");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="icon" aria-label={t("report")} title={t("report")} onClick={() => setOpen(true)}>
        <Flag aria-hidden />
      </Button>
      {open && <ReportDialog open onClose={() => setOpen(false)} targetType="profile" targetId={profileId} />}
    </>
  );
}
