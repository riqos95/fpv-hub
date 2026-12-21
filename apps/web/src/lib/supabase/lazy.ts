"use client";

import { isSupabaseConfigured } from "./env";

/**
 * Klient Supabase wczytywany dopiero, gdy jest potrzebny (ok. 70 kB mniej na każdej stronie).
 * Nawigacja i menu używają tylko tego pliku; zwykły import z ./client zostaje w edytorach.
 */
export async function loadBrowserClient() {
  if (!isSupabaseConfigured()) return null;
  return (await import("./client")).getBrowserClient();
}

/** Czy przeglądarka ma ciasteczko sesji. Tylko podpowiedź dla interfejsu, nie autoryzacja. */
export function hasSessionCookie(): boolean {
  return /(?:^|;\s*)sb-[^=;]*-auth-token(?:\.\d+)?=/.test(document.cookie);
}
