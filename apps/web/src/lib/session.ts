/**
 * Stan sesji dla nawigacji (tylko do ukrywania pozycji menu, NIE do autoryzacji).
 * Do czasu Etapu 2 (Supabase Auth) użytkownik jest zawsze anonimowy.
 */
export type NavSession = { isAuthenticated: boolean; isStaff: boolean };

const ANONYMOUS: NavSession = { isAuthenticated: false, isStaff: false };

export function useSession(): NavSession {
  return ANONYMOUS;
}
