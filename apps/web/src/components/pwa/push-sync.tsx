"use client";

import { useLocale } from "next-intl";
import { useEffect } from "react";
import { useSession } from "@/lib/session";
import { syncPush } from "./push";

/** Raz na wczytanie strony dopasowuje powiadomienia urządzenia do zalogowanego konta i języka. */
export function PushSync() {
  const { user } = useSession();
  const locale = useLocale();
  const userId = user?.id;
  useEffect(() => {
    if (userId) void syncPush(locale).catch(() => undefined);
  }, [userId, locale]);
  return null;
}
