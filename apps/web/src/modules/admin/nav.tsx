"use client";

import { BookOpen, ChartColumn, Cpu, Flag, FolderTree, Gauge, Inbox, Layers, Megaphone, MessageSquarePlus, ScrollText, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin", key: "overview", icon: Gauge, ownerOnly: false },
  { href: "/admin/reports", key: "reports", icon: Flag, ownerOnly: false },
  { href: "/admin/content", key: "content", icon: Layers, ownerOnly: false },
  { href: "/admin/submissions", key: "submissions", icon: Inbox, ownerOnly: false },
  { href: "/admin/feedback", key: "feedback", icon: MessageSquarePlus, ownerOnly: false },
  { href: "/admin/users", key: "users", icon: Users, ownerOnly: false },
  { href: "/admin/articles", key: "articles", icon: BookOpen, ownerOnly: false },
  { href: "/admin/news", key: "news", icon: Megaphone, ownerOnly: false },
  { href: "/admin/visits", key: "visits", icon: ChartColumn, ownerOnly: true },
  { href: "/admin/components", key: "components", icon: Cpu, ownerOnly: true },
  { href: "/admin/categories", key: "categories", icon: FolderTree, ownerOnly: true },
  { href: "/admin/audit", key: "audit", icon: ScrollText, ownerOnly: true },
] as const;

/** Nawigacja panelu. Sekcje tylko dla ownera są ukryte dla moderatora (i tak chroni je baza i 404). */
export function AdminNav({
  isOwner,
  openReports,
  pendingSubmissions = null,
  newFeedback = null,
}: {
  isOwner: boolean;
  openReports: number | null;
  pendingSubmissions?: number | null;
  newFeedback?: number | null;
}) {
  const t = useTranslations("admin.nav");
  const pathname = usePathname();
  return (
    <nav aria-label={t("label")} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
      {ITEMS.filter((i) => isOwner || !i.ownerOnly).map(({ href, key, icon: Icon }) => {
        const active = href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium",
              active ? "bg-accent-soft text-accent" : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {t(key)}
            {key === "reports" && !!openReports && (
              <span className="ml-auto rounded-full bg-warning/15 px-2 text-xs text-warning" data-testid="nav-open-reports">
                {openReports}
              </span>
            )}
            {key === "feedback" && !!newFeedback && (
              <span className="ml-auto rounded-full bg-warning/15 px-2 text-xs text-warning" data-testid="nav-new-feedback">
                {newFeedback}
              </span>
            )}
            {key === "submissions" && !!pendingSubmissions && (
              <span className="ml-auto rounded-full bg-warning/15 px-2 text-xs text-warning" data-testid="nav-pending-submissions">
                {pendingSubmissions}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
