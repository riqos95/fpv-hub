/**
 * Konfiguracja Supabase dostępna w przeglądarce. Klucz "anon"/"publishable" jest publiczny
 * z założenia (dostęp chroni RLS). Klucz service_role NIGDY nie trafia do zmiennych NEXT_PUBLIC_*.
 */
export type SupabasePublicEnv = { url: string; anonKey: string };

export function getSupabaseEnv(): SupabasePublicEnv | null {
  // Odwołania wprost (nie dynamiczne), żeby Next.js wkompilował wartości do bundla klienta.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnv() !== null;
}

/**
 * Publiczny adres aplikacji (linki w e-mailach). Kolejność:
 * 1. NEXT_PUBLIC_SITE_URL (jawnie ustawiony, np. własna domena),
 * 2. na Vercel: adres produkcyjny projektu albo stały adres gałęzi podglądu (zmienne systemowe Vercel),
 * 3. lokalnie: http://localhost:3000.
 * Wywoływane tylko po stronie serwera.
 */
export function getSiteUrl(env: Record<string, string | undefined> = process.env): string {
  const explicit = env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  if (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (env.VERCEL_ENV === "preview" && (env.VERCEL_BRANCH_URL || env.VERCEL_URL)) return `https://${env.VERCEL_BRANCH_URL ?? env.VERCEL_URL}`;
  return "http://localhost:3000";
}
