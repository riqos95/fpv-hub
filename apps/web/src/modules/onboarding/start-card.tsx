"use client";

import { Check, ChevronRight, Hand, Plane, UserRound, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { useSession } from "@/lib/session";
import { loadBrowserClient } from "@/lib/supabase/lazy";
import { cn } from "@/lib/utils";

/** Znacznik „pominięte” w danych konta (Supabase Auth): działa na każdym urządzeniu i nie jest publiczny. */
const DISMISSED_KEY = "onboarding_dismissed";

type Progress = { userId: string; drone: boolean; hello: boolean };

/**
 * „Zacznij tutaj” dla nowych osób: trzy opcjonalne kroki na stronie głównej.
 * Niczego nie blokuje; znika po pominięciu albo po zrobieniu wszystkich kroków.
 */
export function StartCard() {
  const t = useTranslations("onboarding");
  const { user } = useSession();
  const userId = user?.id ?? null;
  const [progress, setProgress] = useState<Progress | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      const supabase = await loadBrowserClient();
      if (!supabase) return;
      const { data } = await supabase.auth.getUser();
      if (cancelled || !data.user || data.user.user_metadata?.[DISMISSED_KEY]) return;
      const [builds, posts, comments] = await Promise.all([
        supabase.from("builds").select("id").eq("author_id", userId).limit(1),
        supabase.from("posts").select("id").eq("author_id", userId).limit(1),
        supabase.from("comments").select("id").eq("author_id", userId).limit(1),
      ]);
      // Przy błędzie nie pokazujemy karty: lepiej nic niż mylący postęp.
      if (cancelled || builds.error || posts.error || comments.error) return;
      setProgress({ userId, drone: builds.data.length > 0, hello: posts.data.length + comments.data.length > 0 });
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!user || dismissed || !progress || progress.userId !== user.id) return null;

  const steps = [
    { key: "drone", href: "/builds/quick", icon: Plane, done: progress.drone },
    { key: "hello", href: "/community", icon: Hand, done: progress.hello },
    { key: "avatar", href: "/settings/profile", icon: UserRound, done: !!user.avatarUrl },
  ] as const;
  if (steps.every((s) => s.done)) return null;

  function dismiss() {
    setDismissed(true);
    void loadBrowserClient()
      .then((supabase) => supabase?.auth.updateUser({ data: { [DISMISSED_KEY]: true } }))
      .catch(() => undefined);
  }

  return (
    <Card data-testid="start-card" className="border-accent/40">
      <CardContent className="space-y-3 pt-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold">{t("title")}</h2>
            <p className="text-sm text-muted-foreground">{t("text")}</p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground hover:bg-surface-2 hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
            {t("skip")}
          </button>
        </div>
        <ul className="grid gap-2 sm:grid-cols-3">
          {steps.map((s) => {
            const Icon = s.done ? Check : s.icon;
            return (
              <li key={s.key}>
                <Link
                  href={s.href}
                  data-testid={`start-${s.key}`}
                  data-done={s.done}
                  className={cn(
                    "flex h-full items-center gap-3 rounded-md border border-border bg-background/40 p-3 transition-colors hover:border-accent/50 hover:bg-accent-soft",
                    s.done && "opacity-60",
                  )}
                >
                  <Icon className={cn("size-5 shrink-0", s.done ? "text-success" : "text-accent")} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{t(`steps.${s.key}.title`)}</span>
                    <span className="block text-xs text-muted-foreground">{s.done ? t("done") : t(`steps.${s.key}.text`)}</span>
                  </span>
                  {!s.done && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
                </Link>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
