import type { AppRole, Json, Tables } from "../types";
import type { DbClient } from "./profiles";

/**
 * Zapytania panelu admina. Autoryzację egzekwuje baza: RLS (odczyt zgłoszeń, ról, blokad i treści
 * ukrytych tylko dla staff, audit log tylko dla ownera z MFA) i funkcje RPC z `require_staff_mfa`.
 * Te funkcje tylko pobierają dane; bez uprawnień zwracają pusty wynik albo błąd 42501.
 */

export type AdminOverview = {
  open_reports: number;
  users: number;
  users_7d: number;
  active_bans: number;
  posts: number;
  builds: number;
  spots: number;
  articles: number;
  components: number;
  hidden: number;
  storage_bytes: number;
  db_bytes: number;
};

export async function getAdminOverview(db: DbClient): Promise<AdminOverview> {
  const { data, error } = await db.rpc("admin_overview");
  if (error) throw error;
  return data as unknown as AdminOverview;
}

export type VisitDay = { day: string; visitors: number; views: number; signups: number };
export type VisitStats = {
  /** Pierwszy dzień z danymi; null, gdy licznik jeszcze nic nie zapisał. */
  since: string | null;
  /** Ostatnie 30 dni, dziś na końcu. */
  days: VisitDay[];
  sources: { key: string; total: number }[];
  pages: { key: string; total: number }[];
};

/** Odwiedziny strony: tylko owner z MFA (sprawdza baza). */
export async function getVisitStats(db: DbClient): Promise<VisitStats> {
  const { data, error } = await db.rpc("admin_visit_stats");
  if (error) throw error;
  return data as unknown as VisitStats;
}

// ---------------------------------------------------------------- zgłoszenia

export const REPORT_STATUSES = ["open", "resolved", "dismissed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

type Who = { id: string; username: string } | null;

export type AdminReport = Pick<
  Tables<"reports">,
  "id" | "target_type" | "reason" | "details" | "status" | "resolution" | "handled_at" | "created_at"
> & {
  /** Kopia zgłoszonych wiadomości prywatnych (tylko tych, które zgłosił odbiorca). */
  evidence: string | null;
  reporter: Who;
  handler: Who;
  post: { id: string; body: string; hidden_at: string | null; author: Who } | null;
  comment: {
    id: string;
    body: string;
    hidden_at: string | null;
    post_id: string | null;
    build_id: string | null;
    article_id: string | null;
    spot_id: string | null;
    author: Who;
  } | null;
  profile: { id: string; username: string; display_name: string | null; bio: string | null } | null;
  build: { id: string; name: string; hidden_at: string | null; author: Who } | null;
  review: { id: string; body: string | null; rating: number; hidden_at: string | null; component_id: string; author: Who } | null;
  spot: { id: string; name: string; hidden_at: string | null; author: Who } | null;
};

const WHO = "id, username";
const REPORT_SELECT = `id, target_type, reason, details, evidence, status, resolution, handled_at, created_at,
  reporter:profiles!reports_reporter_id_fkey(${WHO}),
  post:posts(id, body, hidden_at, author:profiles!posts_author_id_fkey(${WHO})),
  comment:comments(id, body, hidden_at, post_id, build_id, article_id, spot_id, author:profiles!comments_author_id_fkey(${WHO})),
  profile:profiles!reports_profile_id_fkey(id, username, display_name, bio),
  build:builds(id, name, hidden_at, author:profiles!builds_author_id_fkey(${WHO})),
  review:component_reviews(id, body, rating, hidden_at, component_id, author:profiles!component_reviews_author_id_fkey(${WHO})),
  spot:spots(id, name, hidden_at, author:profiles!spots_author_id_fkey(${WHO}))`;

export async function listReports(
  db: DbClient,
  o: { status: ReportStatus; page?: number; limit?: number },
): Promise<{ reports: AdminReport[]; hasMore: boolean }> {
  const limit = o.limit ?? 20;
  const from = (o.page ?? 0) * limit;
  const { data, error } = await db
    .from("reports")
    .select(REPORT_SELECT)
    .eq("status", o.status)
    .order("created_at", { ascending: o.status === "open" })
    .range(from, from + limit);
  if (error) throw error;
  const rows = (data ?? []) as unknown as Omit<AdminReport, "handler">[];
  return { reports: rows.slice(0, limit).map((r) => ({ ...r, handler: null })), hasMore: rows.length > limit };
}

/** Autor zgłoszonej treści (do blokady konta z poziomu zgłoszenia). */
export function reportTargetAuthor(r: AdminReport): Who {
  return (
    r.post?.author ?? r.comment?.author ?? r.build?.author ?? r.review?.author ?? r.spot?.author ??
    (r.profile ? { id: r.profile.id, username: r.profile.username } : null)
  );
}

// ---------------------------------------------------------------- treści

export const MOD_CONTENT_TYPES = ["post", "comment", "build", "review", "spot"] as const;
export type ModContentType = (typeof MOD_CONTENT_TYPES)[number];

export type ModContentItem = {
  type: ModContentType;
  id: string;
  title: string;
  author: Who;
  hidden_at: string | null;
  hidden_reason: string | null;
  created_at: string;
  /** Ścieżka do treści w aplikacji (bez prefiksu języka). */
  href: string | null;
};

function commentHref(c: { post_id: string | null; build_id: string | null; article_id: string | null; spot_id: string | null; article?: { slug: string } | null }) {
  if (c.post_id) return `/community/post/${c.post_id}`;
  if (c.build_id) return `/builds/${c.build_id}`;
  if (c.article?.slug) return `/knowledge/${c.article.slug}`;
  if (c.spot_id) return `/spots/${c.spot_id}`;
  return null;
}

/**
 * Ostatnie treści danego typu do moderacji. `hiddenOnly` pokazuje tylko ukryte.
 * Staff widzi treści ukryte dzięki RLS; szkice postów i buildów pomijamy (nie są publiczne).
 */
export async function listModContent(
  db: DbClient,
  o: { type: ModContentType; hiddenOnly?: boolean; query?: string | null; page?: number; limit?: number },
): Promise<{ items: ModContentItem[]; hasMore: boolean }> {
  const limit = o.limit ?? 25;
  const from = (o.page ?? 0) * limit;
  const q = o.query?.trim() ? `%${o.query.trim().replace(/[\\%_,()]/g, (m) => `\\${m}`)}%` : null;
  const to = from + limit;

  const finish = <T>(rows: T[] | null, map: (r: T) => ModContentItem) => {
    const all = (rows ?? []).map(map);
    return { items: all.slice(0, limit), hasMore: all.length > limit };
  };

  switch (o.type) {
    case "post": {
      let qb = db
        .from("posts")
        .select(`id, body, hidden_at, hidden_reason, created_at, author:profiles!posts_author_id_fkey(${WHO})`)
        .not("published_at", "is", null);
      if (o.hiddenOnly) qb = qb.not("hidden_at", "is", null);
      if (q) qb = qb.ilike("body", q);
      const { data, error } = await qb.order("created_at", { ascending: false }).range(from, to);
      if (error) throw error;
      return finish(data as unknown as { id: string; body: string; hidden_at: string | null; hidden_reason: string | null; created_at: string; author: Who }[], (r) => ({
        type: "post", id: r.id, title: r.body, author: r.author, hidden_at: r.hidden_at, hidden_reason: r.hidden_reason,
        created_at: r.created_at, href: `/community/post/${r.id}`,
      }));
    }
    case "comment": {
      let qb = db
        .from("comments")
        .select(`id, body, hidden_at, hidden_reason, created_at, post_id, build_id, article_id, spot_id, article:articles(slug), author:profiles!comments_author_id_fkey(${WHO})`);
      if (o.hiddenOnly) qb = qb.not("hidden_at", "is", null);
      if (q) qb = qb.ilike("body", q);
      const { data, error } = await qb.order("created_at", { ascending: false }).range(from, to);
      if (error) throw error;
      type Row = { id: string; body: string; hidden_at: string | null; hidden_reason: string | null; created_at: string; post_id: string | null; build_id: string | null; article_id: string | null; spot_id: string | null; article: { slug: string } | null; author: Who };
      return finish(data as unknown as Row[], (r) => ({
        type: "comment", id: r.id, title: r.body, author: r.author, hidden_at: r.hidden_at, hidden_reason: r.hidden_reason,
        created_at: r.created_at, href: commentHref(r),
      }));
    }
    case "build": {
      let qb = db
        .from("builds")
        .select(`id, name, hidden_at, hidden_reason, created_at, author:profiles!builds_author_id_fkey(${WHO})`)
        .not("published_at", "is", null)
        .eq("is_demo", false);
      if (o.hiddenOnly) qb = qb.not("hidden_at", "is", null);
      if (q) qb = qb.ilike("name", q);
      const { data, error } = await qb.order("created_at", { ascending: false }).range(from, to);
      if (error) throw error;
      return finish(data as unknown as { id: string; name: string; hidden_at: string | null; hidden_reason: string | null; created_at: string; author: Who }[], (r) => ({
        type: "build", id: r.id, title: r.name, author: r.author, hidden_at: r.hidden_at, hidden_reason: r.hidden_reason,
        created_at: r.created_at, href: `/builds/${r.id}`,
      }));
    }
    case "review": {
      let qb = db
        .from("component_reviews")
        .select(`id, body, rating, hidden_at, hidden_reason, created_at, component_id, author:profiles!component_reviews_author_id_fkey(${WHO})`);
      if (o.hiddenOnly) qb = qb.not("hidden_at", "is", null);
      if (q) qb = qb.ilike("body", q);
      const { data, error } = await qb.order("created_at", { ascending: false }).range(from, to);
      if (error) throw error;
      return finish(data as unknown as { id: string; body: string | null; rating: number; hidden_at: string | null; hidden_reason: string | null; created_at: string; component_id: string; author: Who }[], (r) => ({
        type: "review", id: r.id, title: `${"★".repeat(r.rating)} ${r.body ?? ""}`.trim(), author: r.author, hidden_at: r.hidden_at,
        hidden_reason: r.hidden_reason, created_at: r.created_at, href: `/components/${r.component_id}`,
      }));
    }
    case "spot": {
      let qb = db
        .from("spots")
        .select(`id, name, hidden_at, hidden_reason, created_at, author:profiles!spots_author_id_fkey(${WHO})`);
      if (o.hiddenOnly) qb = qb.not("hidden_at", "is", null);
      if (q) qb = qb.ilike("name", q);
      const { data, error } = await qb.order("created_at", { ascending: false }).range(from, to);
      if (error) throw error;
      return finish(data as unknown as { id: string; name: string; hidden_at: string | null; hidden_reason: string | null; created_at: string; author: Who }[], (r) => ({
        type: "spot", id: r.id, title: r.name, author: r.author, hidden_at: r.hidden_at, hidden_reason: r.hidden_reason,
        created_at: r.created_at, href: `/spots/${r.id}`,
      }));
    }
  }
}

// ---------------------------------------------------------------- użytkownicy

export type AdminUser = {
  id: string;
  username: string;
  display_name: string | null;
  created_at: string;
  role: AppRole | null;
  ban: { reason: string; banned_at: string; expires_at: string | null } | null;
};

/**
 * Użytkownicy (profil + rola + aktywna blokada). Role i blokady odczytuje tylko staff (RLS).
 * Adresy e-mail nie są pobierane: panel ich nie potrzebuje.
 */
export async function listAdminUsers(
  db: DbClient,
  o: { query?: string | null; filter?: "all" | "staff" | "banned"; page?: number; limit?: number } = {},
): Promise<{ users: AdminUser[]; hasMore: boolean }> {
  const limit = o.limit ?? 25;
  const from = (o.page ?? 0) * limit;
  const now = new Date();

  let ids: string[] | null = null;
  if (o.filter === "staff") {
    const { data, error } = await db.from("user_roles").select("user_id");
    if (error) throw error;
    ids = (data ?? []).map((r) => r.user_id);
  } else if (o.filter === "banned") {
    const { data, error } = await db.from("account_bans").select("user_id, expires_at");
    if (error) throw error;
    ids = (data ?? []).filter((b) => !b.expires_at || new Date(b.expires_at) > now).map((b) => b.user_id);
  }
  if (ids && ids.length === 0) return { users: [], hasMore: false };

  let qb = db.from("profiles").select("id, username, display_name, created_at");
  if (ids) qb = qb.in("id", ids);
  const query = o.query?.trim().toLowerCase();
  if (query) {
    const safe = query.replace(/[\\%_,()]/g, (m) => `\\${m}`);
    qb = qb.or(`username.ilike.%${safe}%,display_name.ilike.%${safe}%`);
  }
  const { data, error } = await qb.order("created_at", { ascending: false }).range(from, from + limit);
  if (error) throw error;
  const rows = (data ?? []).slice(0, limit);
  const pageIds = rows.map((r) => r.id);
  if (pageIds.length === 0) return { users: [], hasMore: false };

  const [roles, bans] = await Promise.all([
    db.from("user_roles").select("user_id, role").in("user_id", pageIds),
    db.from("account_bans").select("user_id, reason, banned_at, expires_at").in("user_id", pageIds),
  ]);
  if (roles.error) throw roles.error;
  if (bans.error) throw bans.error;
  const roleOf = new Map((roles.data ?? []).map((r) => [r.user_id, r.role]));
  const banOf = new Map(
    (bans.data ?? [])
      .filter((b) => !b.expires_at || new Date(b.expires_at) > now)
      .map((b) => [b.user_id, { reason: b.reason, banned_at: b.banned_at, expires_at: b.expires_at }]),
  );
  return {
    users: rows.map((r) => ({ ...r, role: roleOf.get(r.id) ?? null, ban: banOf.get(r.id) ?? null })),
    hasMore: (data ?? []).length > limit,
  };
}

// ---------------------------------------------------------------- audit log

export type AuditEntry = Pick<
  Tables<"admin_audit_log">,
  "id" | "actor_id" | "actor_role" | "action" | "target_table" | "target_id" | "created_at"
> & { old_data: Json | null; new_data: Json | null };

/** Audit log (tylko owner z MFA, inaczej RLS zwraca pusty wynik). Paginacja kursorem po id. */
export async function listAuditLog(
  db: DbClient,
  o: { action?: string | null; before?: number | null; limit?: number } = {},
): Promise<{ entries: AuditEntry[]; hasMore: boolean }> {
  const limit = o.limit ?? 50;
  let qb = db
    .from("admin_audit_log")
    .select("id, actor_id, actor_role, action, target_table, target_id, old_data, new_data, created_at");
  if (o.action?.trim()) qb = qb.ilike("action", `${o.action.trim().replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
  if (o.before) qb = qb.lt("id", o.before);
  const { data, error } = await qb.order("id", { ascending: false }).limit(limit + 1);
  if (error) throw error;
  const rows = data ?? [];
  return { entries: rows.slice(0, limit), hasMore: rows.length > limit };
}

/** Nazwy użytkowników dla listy id (np. aktorów w audit logu). */
export async function usernamesByIds(db: DbClient, ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const { data, error } = await db.from("profiles").select("id, username").in("id", unique);
  if (error) throw error;
  return new Map((data ?? []).map((p) => [p.id, p.username]));
}

// ---------------------------------------------------------------- aktualności

export type NewsItem = Pick<Tables<"news_items">, "id" | "author_id" | "title" | "body" | "link_url" | "published_at" | "created_at" | "updated_at"> & {
  author: Who;
};

const NEWS_SELECT = `id, author_id, title, body, link_url, published_at, created_at, updated_at, author:profiles!news_items_author_id_fkey(${WHO})`;

/** Opublikowane aktualności (dashboard). */
export async function listPublishedNews(db: DbClient, limit = 5): Promise<NewsItem[]> {
  const { data, error } = await db
    .from("news_items")
    .select(NEWS_SELECT)
    .not("published_at", "is", null)
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as NewsItem[];
}

/** Wszystkie aktualności, także szkice (RLS: szkice widzi tylko staff). */
export async function listAllNews(db: DbClient, limit = 100): Promise<NewsItem[]> {
  const { data, error } = await db.from("news_items").select(NEWS_SELECT).order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as NewsItem[];
}

// ---------------------------------------------------------------- artykuły (redakcja)

export type AdminArticle = Pick<Tables<"articles">, "id" | "slug" | "title" | "published_at" | "updated_at" | "is_demo" | "author_id"> & {
  category: { slug: string; name_pl: string; name_en: string } | null;
  author: Who;
};

export async function listAdminArticles(db: DbClient, o: { status?: "all" | "draft" | "published"; query?: string | null } = {}): Promise<AdminArticle[]> {
  let qb = db
    .from("articles")
    .select(`id, slug, title, published_at, updated_at, is_demo, author_id, category:article_categories(slug, name_pl, name_en), author:profiles!articles_author_id_fkey(${WHO})`);
  if (o.status === "draft") qb = qb.is("published_at", null);
  if (o.status === "published") qb = qb.not("published_at", "is", null);
  if (o.query?.trim()) qb = qb.ilike("title", `%${o.query.trim().replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
  const { data, error } = await qb.order("updated_at", { ascending: false }).limit(200);
  if (error) throw error;
  return (data ?? []) as unknown as AdminArticle[];
}
