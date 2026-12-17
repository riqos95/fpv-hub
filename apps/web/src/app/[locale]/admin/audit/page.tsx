import { adminQuery } from "@fpv/core";
import type { Locale } from "@fpv/i18n";
import { listAuditLog, usernamesByIds } from "@fpv/db";
import { ChevronRight } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/modules/admin/server";
import { AdminHeader, Empty, formatDateTime, SearchForm } from "@/modules/admin/ui";

function Json({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="text-muted-foreground">—</span>;
  return <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded bg-background/60 p-2 text-[11px] leading-snug">{JSON.stringify(value, null, 2)}</pre>;
}

/** Audit log: tylko do odczytu, tylko owner z MFA (RLS). Brak przycisków edycji: baza i tak blokuje zmiany. */
export default async function Page({ params, searchParams }: PageProps<"/[locale]/admin/audit">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const ctx = await requireAdmin(locale, "/admin/audit", { ownerOnly: true });
  if (!ctx) return null;
  const sp = await searchParams;
  const q = adminQuery(sp.q, 40);
  const beforeRaw = Number(Array.isArray(sp.before) ? sp.before[0] : sp.before);
  const before = Number.isSafeInteger(beforeRaw) && beforeRaw > 0 ? beforeRaw : null;
  const t = await getTranslations("admin.audit");
  const { entries, hasMore } = await listAuditLog(ctx.supabase, { action: q, before });
  const names = await usernamesByIds(ctx.supabase, entries.flatMap((e) => (e.actor_id ? [e.actor_id] : [])));

  return (
    <>
      <AdminHeader title={t("title")} description={t("description")} />
      <SearchForm query={q} hidden={{}} placeholder={t("search")} />
      {entries.length === 0 ? (
        <Empty>{t("empty")}</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[40rem] text-sm" data-testid="audit-table">
            <thead className="bg-surface-2 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t("when")}</th>
                <th className="px-3 py-2 font-medium">{t("who")}</th>
                <th className="px-3 py-2 font-medium">{t("action")}</th>
                <th className="px-3 py-2 font-medium">{t("target")}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-t border-border align-top" data-testid="audit-row">
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{formatDateTime(e.created_at, locale)}</td>
                  <td className="px-3 py-2 text-xs">
                    {e.actor_id ? (names.get(e.actor_id) ? `@${names.get(e.actor_id)}` : e.actor_id.slice(0, 8)) : t("system")}
                    {e.actor_role && <span className="block text-muted-foreground">{e.actor_role}</span>}
                  </td>
                  <td className="px-3 py-2">
                    <details>
                      <summary className="cursor-pointer font-mono text-xs">{e.action}</summary>
                      <div className="mt-2 grid gap-2 md:grid-cols-2">
                        <div>
                          <p className="mb-1 text-xs text-muted-foreground">{t("before")}</p>
                          <Json value={e.old_data} />
                        </div>
                        <div>
                          <p className="mb-1 text-xs text-muted-foreground">{t("after")}</p>
                          <Json value={e.new_data} />
                        </div>
                      </div>
                    </details>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                    {e.target_table}
                    {e.target_id && <span className="block break-all">{e.target_id}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {hasMore && (
        <div className="flex justify-end">
          <Button asChild variant="secondary" size="sm">
            <Link href={{ pathname: "/admin/audit", query: { ...(q ? { q } : {}), before: String(entries.at(-1)!.id) } }}>
              {t("older")}
              <ChevronRight aria-hidden />
            </Link>
          </Button>
        </div>
      )}
    </>
  );
}
