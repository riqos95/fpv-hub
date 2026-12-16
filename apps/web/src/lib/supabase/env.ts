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

/** Publiczny adres aplikacji (do linków w e-mailach). W produkcji ustaw NEXT_PUBLIC_SITE_URL. */
export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
