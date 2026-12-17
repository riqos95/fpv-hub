import type { Locale } from "@fpv/i18n";
import { postMediaUrl } from "@fpv/db";
import { setRequestLocale } from "next-intl/server";
import { createPublicClient } from "@/lib/supabase/public";
import { type DashboardActivity, type DashboardPost, DashboardPage } from "@/modules/dashboard/dashboard-page";

// Publiczne dane odświeżane co minutę (ISR): mało zapytań do bazy w planie Free.
export const revalidate = 60;

async function loadDashboard(): Promise<{ latestPosts: DashboardPost[] | null; activity: DashboardActivity | null }> {
  const db = createPublicClient();
  if (!db) return { latestPosts: null, activity: null };
  try {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const [posts, p7, c7, members] = await Promise.all([
      db
        .from("posts")
        .select(
          "id, body, category, comment_count, reaction_count, author:profiles!posts_author_id_fkey(username, display_name), media:post_media(kind, path, position)",
        )
        .not("published_at", "is", null)
        .is("hidden_at", null)
        .order("published_at", { ascending: false })
        .limit(5),
      db.from("posts").select("id", { count: "exact", head: true }).gte("published_at", since).is("hidden_at", null),
      db.from("comments").select("id", { count: "exact", head: true }).gte("created_at", since),
      db.from("profiles").select("id", { count: "exact", head: true }),
    ]);
    if (posts.error) throw posts.error;
    const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
    return {
      latestPosts: (posts.data ?? []).map((p) => {
        // Miniaturka: pierwsze zdjęcie posta (ten sam plik co w feedzie, więc zwykle jest już w cache przeglądarki).
        const media = [...(p.media ?? [])].sort((a, b) => a.position - b.position);
        const image = media.find((m) => m.kind === "image");
        return {
        id: p.id,
        body: p.body,
        category: p.category,
        author: p.author?.display_name ?? p.author?.username ?? "",
        username: p.author?.username ?? null,
        comments: p.comment_count,
        reactions: p.reaction_count,
        thumbnail: image ? postMediaUrl(baseUrl, image.path) : null,
        hasVideo: media.some((m) => m.kind === "video"),
        };
      }),
      activity: { posts7d: p7.count ?? 0, comments7d: c7.count ?? 0, members: members.count ?? 0 },
    };
  } catch {
    // Brak połączenia z bazą nie może zablokować strony głównej.
    return { latestPosts: null, activity: null };
  }
}

export default async function Page({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const data = await loadDashboard();
  return <DashboardPage latestPosts={data.latestPosts} activity={data.activity} />;
}
