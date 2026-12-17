"use client";

import { UserCheck, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { useMessage } from "@/modules/auth/form-parts";
import { setFollowAction } from "./actions";

export function FollowButton({ userId, initial }: { userId: string; initial: boolean }) {
  const t = useTranslations("community.follow");
  const msg = useMessage();
  const router = useRouter();
  const [following, setFollowing] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        variant={following ? "secondary" : "default"}
        disabled={pending}
        aria-pressed={following}
        data-testid="follow-button"
        onClick={() => {
          const next = !following;
          setFollowing(next);
          setError(null);
          start(async () => {
            const res = await setFollowAction(userId, next);
            if (!res.ok) {
              setFollowing(!next);
              setError(res.error);
              return;
            }
            router.refresh();
          });
        }}
      >
        {following ? <UserCheck aria-hidden /> : <UserPlus aria-hidden />}
        {following ? t("unfollow") : t("follow")}
      </Button>
      {error && (
        <span role="alert" className="text-xs text-danger">
          {msg(error)}
        </span>
      )}
    </div>
  );
}
