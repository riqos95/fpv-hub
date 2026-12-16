import { avatarUrl, getOwnBan, getProfileById } from "@fpv/db";
import type { Locale } from "@fpv/i18n";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getCurrentUser } from "@/lib/supabase/server";
import { AvatarUploader } from "@/modules/profile/avatar-uploader";
import { ProfileForm } from "@/modules/profile/profile-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("settings");
  return { title: t("profile"), robots: { index: false } };
}

export default async function ProfileSettingsPage({ params }: PageProps<"/[locale]/settings/profile">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const t = await getTranslations();
  const { supabase, user } = await getCurrentUser();
  if (!supabase || !user) notFound();
  const [profile, ban] = await Promise.all([getProfileById(supabase, user.id), getOwnBan(supabase, user.id)]);
  if (!profile) notFound();
  const env = getSupabaseEnv()!;

  return (
    <div className="space-y-5">
      {ban && (
        <Alert variant="danger">
          <p className="font-medium">{t("profile.banned.title")}</p>
          <p>{t("profile.banned.reason", { reason: ban.reason })}</p>
        </Alert>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{t("profile.avatar.title")}</CardTitle>
          <Link href={`/u/${profile.username}`} className="text-xs font-medium text-accent hover:underline">
            {t("profile.viewPublic")}
          </Link>
        </CardHeader>
        <CardContent>
          <AvatarUploader userId={user.id} name={profile.display_name ?? profile.username} src={avatarUrl(env.url, profile.avatar_path)} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("profile.details")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileForm profile={profile} />
        </CardContent>
      </Card>
    </div>
  );
}
