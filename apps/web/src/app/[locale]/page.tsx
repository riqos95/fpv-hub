import type { Locale } from "@fpv/i18n";
import { BUILD_MEDIA_BUCKET, categoryName, listArticles, listBuilds, listComponents, listPublishedNews, postMediaUrl, publicStorageUrl } from "@fpv/db";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { withSeo } from "@/lib/seo";
import { getSiteUrl } from "@/lib/supabase/env";
import { createPublicClient } from "@/lib/supabase/public";
import {
  type DashboardActivity,
  type DashboardBuild,
  type DashboardComponent,
  type DashboardGuide,
  type DashboardNews,
  type DashboardPost,
  DashboardPage,
} from "@/modules/dashboard/dashboard-page";

// Publiczne dane odświeżane co minutę (ISR): mało zapytań do bazy w planie Free.
export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  setRequestLocale((await params).locale as Locale);
  return withSeo("home", {});
}

type DashboardData = {
  latestPosts: DashboardPost[] | null;
  activity: DashboardActivity | null;
  popularBuilds: DashboardBuild[] | null;
  newComponents: DashboardComponent[] | null;
  guides: DashboardGuide[] | null;
  news: DashboardNews[] | null;
};

const EMPTY: DashboardData = { latestPosts: null, activity: null, popularBuilds: null, newComponents: null, guides: null, news: null };

/** Poradniki i aktualności (z panelu admina): osobno, błąd nie wyłącza reszty strony. */
async function loadEditorial(db: NonNullable<ReturnType<typeof createPublicClient>>, locale: string) {
  const [guides, news] = await Promise.all([
    listArticles(db, { limit: 4 }).then(
      (r) =>
        r.articles.map((a) => ({
          slug: a.slug,
          title: a.title,
          category: a.category ? (locale === "en" ? a.category.name_en : a.category.name_pl) : "",
          isDemo: a.is_demo,
        })),
      () => null,
    ),
    listPublishedNews(db, 4).then(
      (r) => r.map((n) => ({ id: n.id, title: n.title, body: n.body, linkUrl: n.link_url, publishedAt: n.published_at ?? n.created_at })),
      () => null,
    ),
  ]);
  return { guides, news };
}

/** Buildy i komponenty: osobno, żeby błąd jednej sekcji nie wyłączał pozostałych. */
async function loadCatalog(db: NonNullable<ReturnType<typeof createPublicClient>>, locale: string, baseUrl: string) {
  try {
    const [builds, components] = await Promise.all([
      listBuilds(db, { sort: "top", limit: 4 }),
      listComponents(db, { sort: "new", limit: 6 }),
    ]);
    return {
      popularBuilds: builds.builds.map((b) => ({
        id: b.id,
        name: b.name,
        category: b.category,
        cost: b.est_cost_pln === null ? null : Number(b.est_cost_pln),
        ratingAvg: b.rating_avg === null ? null : Number(b.rating_avg),
        ratingCount: b.rating_count,
        isDemo: b.is_demo,
        thumbnail: b.media[0] ? publicStorageUrl(baseUrl, BUILD_MEDIA_BUCKET, b.media[0].thumb_path ?? b.media[0].path) : null,
      })),
      newComponents: components.components.map((c) => ({
        id: c.id,
        name: c.name,
        manufacturer: c.manufacturer,
        category: categoryName(c.category, locale),
        icon: c.category?.icon ?? null,
        price: c.price_pln !== null ? Number(c.price_pln) : (c.build_price?.median ?? null),
        priceFromBuilds: c.price_pln === null && !!c.build_price,
        isDemo: c.is_demo,
      })),
    };
  } catch {
    return { popularBuilds: null, newComponents: null };
  }
}

async function loadDashboard(locale: string): Promise<DashboardData> {
  const db = createPublicClient();
  if (!db) return EMPTY;
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const [catalog, editorial] = await Promise.all([loadCatalog(db, locale, baseUrl), loadEditorial(db, locale)]);
  try {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const [posts, p7, c7, members] = await Promise.all([
      db
        .from("posts")
        .select(
          "id, body, category, comment_count, reaction_count, author:profiles!posts_author_id_fkey(username, display_name), media:post_media(kind, path, thumb_path, position)",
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
    return {
      ...catalog,
      ...editorial,
      latestPosts: (posts.data ?? []).map((p) => {
        // Miniaturka: pierwsze zdjęcie posta (ten sam plik co w feedzie, więc zwykle jest już w cache przeglądarki).
        const media = [...(p.media ?? [])].sort((a, b) => a.position - b.position);
        const image = media.find((m) => m.kind === "image");
        const video = media.find((m) => m.kind === "video");
        return {
        id: p.id,
        body: p.body,
        category: p.category,
        author: p.author?.display_name ?? p.author?.username ?? "",
        username: p.author?.username ?? null,
        comments: p.comment_count,
        reactions: p.reaction_count,
        thumbnail: image
          ? postMediaUrl(baseUrl, image.thumb_path ?? image.path)
          : video?.thumb_path
            ? postMediaUrl(baseUrl, video.thumb_path)
            : null,
        hasVideo: !!video,
        };
      }),
      activity: { posts7d: p7.count ?? 0, comments7d: c7.count ?? 0, members: members.count ?? 0 },
    };
  } catch {
    // Brak połączenia z bazą nie może zablokować strony głównej.
    return { ...EMPTY, ...catalog, ...editorial };
  }
}

export default async function Page({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  const data = await loadDashboard(locale);
  const t = await getTranslations("app");
  // Nazwa serwisu w wynikach Google (zamiast samego adresu vercel.app).
  const site = { "@context": "https://schema.org", "@type": "WebSite", name: t("name"), url: `${getSiteUrl()}/${locale}`, description: t("description"), inLanguage: locale };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(site).replace(/</g, "\\u003c") }} />
      <DashboardPage {...data} />
    </>
  );
}
