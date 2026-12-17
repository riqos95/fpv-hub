"use client";

import { Flag, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { BookmarkButton } from "@/modules/community/post-parts";
import { ReportDialog } from "@/modules/community/report-dialog";

export function SpotActions({
  spotId,
  isAuthor,
  loggedIn,
  bookmarked,
}: {
  spotId: string;
  isAuthor: boolean;
  loggedIn: boolean;
  bookmarked: boolean;
}) {
  const t = useTranslations("spots.actions");
  const [reporting, setReporting] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {isAuthor && (
        <Button asChild variant="secondary" size="sm" className="h-9">
          <Link href={`/spots/${spotId}/edit`} data-testid="spot-edit">
            <Pencil aria-hidden />
            {t("edit")}
          </Link>
        </Button>
      )}
      {loggedIn && <BookmarkButton targetId={spotId} initial={bookmarked} kind="spot" withLabel />}
      {loggedIn && !isAuthor && (
        <Button type="button" variant="ghost" size="sm" className="h-9" onClick={() => setReporting(true)} data-testid="spot-report">
          <Flag aria-hidden />
          {t("report")}
        </Button>
      )}
      {!loggedIn && (
        <Button asChild variant="secondary" size="sm" className="h-9">
          <Link href={{ pathname: "/auth/login", query: { next: `/spots/${spotId}` } }}>{t("login")}</Link>
        </Button>
      )}
      {reporting && <ReportDialog open onClose={() => setReporting(false)} targetType="spot" targetId={spotId} />}
    </div>
  );
}
