"use client";

import { Copy, Flag, Loader2, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { useMessage } from "@/modules/auth/form-parts";
import { BookmarkButton } from "@/modules/community/post-parts";
import { ReportDialog } from "@/modules/community/report-dialog";
import { copyBuildAction, deleteBuildAction } from "./actions";
import { CompareToggle } from "./compare";

export function BuildActions({
  buildId,
  isAuthor,
  loggedIn,
  published,
  bookmarked,
  canReport,
}: {
  buildId: string;
  isAuthor: boolean;
  loggedIn: boolean;
  published: boolean;
  bookmarked: boolean;
  canReport: boolean;
}) {
  const t = useTranslations("builds.actions");
  const msg = useMessage();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [pending, start] = useTransition();

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {isAuthor && (
          <>
            <Button asChild size="sm" variant="secondary">
              <Link href={`/builds/${buildId}/edit`}>
                <Pencil aria-hidden />
                {t("edit")}
              </Link>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                if (!window.confirm(t("deleteConfirm"))) return;
                setError(null);
                start(async () => {
                  const res = await deleteBuildAction(buildId);
                  if (!res.ok) return setError(res.error ?? "community.errors.generic");
                  router.replace("/builds");
                  router.refresh();
                });
              }}
            >
              <Trash2 aria-hidden />
              {t("delete")}
            </Button>
          </>
        )}
        {loggedIn ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={pending}
            data-testid="copy-build"
            onClick={() => {
              setError(null);
              start(async () => {
                const res = await copyBuildAction(buildId);
                if (!res.ok) return setError(res.error);
                router.push(`/builds/${res.buildId}/edit?copied=1`);
              });
            }}
          >
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Copy aria-hidden />}
            {t("copy")}
          </Button>
        ) : (
          <Button asChild size="sm" variant="secondary">
            <Link href={{ pathname: "/auth/login", query: { next: `/builds/${buildId}` } }}>
              <Copy aria-hidden />
              {t("loginToCopy")}
            </Link>
          </Button>
        )}
        {loggedIn && <BookmarkButton targetId={buildId} initial={bookmarked} kind="build" withLabel />}
        {published && <CompareToggle kind="builds" id={buildId} className="h-9" />}
        {canReport && (
          <Button size="sm" variant="ghost" onClick={() => setReporting(true)}>
            <Flag aria-hidden />
            {t("report")}
          </Button>
        )}
      </div>
      {error && <Alert variant="danger">{msg(error)}</Alert>}
      {reporting && <ReportDialog open onClose={() => setReporting(false)} targetType="build" targetId={buildId} />}
    </div>
  );
}
