import { avatarUrl, listMessages } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { Link, redirect } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { Chat } from "@/modules/messages/chat";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("messages");
  return { title: t("title"), robots: { index: false } };
}

export default async function ConversationPage({ params }: PageProps<"/[locale]/messages/[username]">) {
  const { locale, username } = await params;
  setRequestLocale(locale as Locale);
  const { supabase, user } = await getCurrentUser();
  const env = getSupabaseEnv();
  if (!supabase || !user || !env) {
    return redirect({ href: { pathname: "/auth/login", query: { next: `/messages/${username}` } }, locale: locale as Locale });
  }
  const { data: peer } = await supabase.from("profiles").select("id, username, display_name, avatar_path").eq("username", username.toLowerCase()).maybeSingle();
  if (!peer || peer.id === user.id) notFound();
  const t = await getTranslations("messages");
  const [{ messages, hasMore }, block] = await Promise.all([
    listMessages(supabase, user.id, peer.id),
    supabase.from("user_blocks").select("blocked_id").eq("blocked_id", peer.id).maybeSingle(),
  ]);
  const name = peer.display_name ?? peer.username;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/messages" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        {t("back")}
      </Link>
      <h1 className="text-xl font-semibold tracking-tight">
        <Link href={`/u/${peer.username}`} className="inline-flex max-w-full items-center gap-3 hover:underline">
          <Avatar src={avatarUrl(env.url, peer.avatar_path)} name={name} className="size-10" />
          <span className="truncate">{name}</span>
        </Link>
      </h1>
      <Chat key={peer.id} me={user.id} peer={{ id: peer.id, name }} initial={messages} initialHasMore={hasMore} initialBlocked={!!block.data} />
    </div>
  );
}
