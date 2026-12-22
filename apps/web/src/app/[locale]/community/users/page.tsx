import { normalizeUserSearch } from "@fpv/core";
import { avatarUrl, searchProfiles } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import { ArrowLeft, Search } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { RankBadge } from "@/modules/ranks/rank-badge";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("community.users");
  return { title: t("title"), robots: { index: false } };
}

export default async function UsersSearchPage({ params, searchParams }: PageProps<"/[locale]/community/users">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations("community");
  const sp = await searchParams;
  const raw = typeof sp.q === "string" ? sp.q : "";
  const q = normalizeUserSearch(raw);
  const supabase = await createClient();
  const env = getSupabaseEnv();
  if (!supabase || !env) notFound();
  const results = q ? await searchProfiles(supabase, q) : [];

  return (
    <div className="animate-fade-up mx-auto max-w-2xl space-y-5">
      <Link href="/community" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("backToFeed")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("users.title")}</h1>
      <form className="flex gap-2" role="search">
        <Input name="q" defaultValue={raw} aria-label={t("users.placeholder")} placeholder={t("users.placeholder")} maxLength={40} autoFocus />
        <Button type="submit">
          <Search aria-hidden />
          {t("users.submit")}
        </Button>
      </form>
      {!q ? (
        <p className="text-sm text-muted-foreground">{t("users.hint")}</p>
      ) : results.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">{t("users.empty")}</Card>
      ) : (
        <ul className="space-y-2" data-testid="user-results">
          {results.map((p) => (
            <li key={p.id}>
              <Link prefetch={false} href={`/u/${p.username}`} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3 hover:bg-surface-2">
                <Avatar src={avatarUrl(env.url, p.avatar_path)} name={p.display_name ?? p.username} />
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-medium">
                    <span className="truncate">{p.display_name ?? p.username}</span>
                    <RankBadge points={p.points} />
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">@{p.username}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
