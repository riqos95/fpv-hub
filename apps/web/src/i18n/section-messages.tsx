import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";
import type { SectionNamespace } from "./client-messages";
import { MergeMessages } from "./merge-messages";

/** Dokłada komponentom klienckim teksty działu, którego nie ma we wspólnym zestawie. */
export async function SectionMessages({ namespace, children }: { namespace: SectionNamespace; children: ReactNode }) {
  const all = await getMessages();
  return <MergeMessages extra={{ [namespace]: all[namespace] }}>{children}</MergeMessages>;
}
