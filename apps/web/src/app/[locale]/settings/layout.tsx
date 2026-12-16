import type { Locale } from "@fpv/i18n";
import { getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { SettingsNav } from "@/modules/settings/settings-nav";

// Zależy od sesji użytkownika (cookies): zawsze renderowane na żądanie.
export const dynamic = "force-dynamic";

export default async function SettingsLayout({ children, params }: LayoutProps<"/[locale]/settings">) {
  const { locale } = await params;
  const l = locale as Locale;
  if (!isSupabaseConfigured()) redirect({ href: "/auth/login", locale: l });
  const { user } = await getCurrentUser();
  // Ochrona strony (autoryzacja danych i tak odbywa się w RLS).
  if (!user) redirect({ href: { pathname: "/auth/login", query: { next: "/settings/profile" } }, locale: l });
  const t = await getTranslations("settings");

  return (
    <div className="animate-fade-up grid gap-6 lg:grid-cols-[14rem_1fr]">
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <SettingsNav />
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
