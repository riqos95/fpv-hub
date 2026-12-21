"use client";

import { type Messages, NextIntlClientProvider, useLocale, useMessages } from "next-intl";
import { type ReactNode, useMemo } from "react";

export function MergeMessages({ extra, children }: { extra: Partial<Messages>; children: ReactNode }) {
  const base = useMessages();
  const locale = useLocale();
  const messages = useMemo(() => ({ ...base, ...extra }), [base, extra]);
  return <NextIntlClientProvider locale={locale} messages={messages}>{children}</NextIntlClientProvider>;
}
