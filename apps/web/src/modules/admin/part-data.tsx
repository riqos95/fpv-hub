import { partSearchLinks } from "@fpv/core";
import type { PartUse } from "@fpv/db";
import { Search } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

/** Dane części podane przez autorów buildów: cena za sztukę, liczba sztuk, notatka i build. */
export function PartUses({ uses }: { uses: PartUse[] }) {
  const t = useTranslations("admin.partData");
  const f = useFormatter();
  if (!uses.length) return null;
  return (
    <ul className="space-y-1 text-sm" data-testid="part-uses">
      {uses.map((u, i) => (
        <li key={i} className="break-words">
          <span className="font-medium">
            {u.price === null ? t("noPrice") : t("price", { price: f.number(u.price, { style: "currency", currency: "PLN" }) })}
          </span>
          <span className="text-muted-foreground">
            {` · ${t("quantity", { count: u.quantity })} · `}
            <Link href={`/builds/${u.build.id}`} className="hover:text-foreground hover:underline">
              {u.build.name}
            </Link>
          </span>
          {u.notes && <span className="block whitespace-pre-line text-muted-foreground">{t("note", { note: u.notes })}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Gotowe wyszukiwania części (otwierają się w nowej karcie); znaleziony link wkleja się w formularzu. */
export function PartSearch({ manufacturer, name }: { manufacturer: string; name: string }) {
  const t = useTranslations("admin.partData");
  const links = partSearchLinks(manufacturer, name);
  if (!links.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="part-search-links">
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <Search className="size-3.5" aria-hidden />
        {t("find")}
      </span>
      {links.map((l) => (
        <a
          key={l.key}
          href={l.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-8 items-center rounded-full border border-border px-3 font-medium hover:bg-surface-2"
        >
          {t(`search.${l.key}`)}
        </a>
      ))}
    </div>
  );
}
