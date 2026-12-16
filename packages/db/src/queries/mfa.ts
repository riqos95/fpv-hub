import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Weryfikacja kodu TOTP z ponowieniem przy `mfa_ip_address_mismatch`.
 * Supabase wymaga, by wyzwanie (challenge) i weryfikacja przyszły z tego samego IP; przy zmianie
 * sieci (Wi-Fi ↔ LTE) lub proxy z wieloma adresami tworzymy nowe wyzwanie i próbujemy ponownie.
 * Inne błędy (np. zły kod) zwracane są od razu, bez ponawiania.
 */
export async function verifyTotp(
  supabase: SupabaseClient,
  factorId: string,
  code: string,
  attempts = 5,
): Promise<{ error: { code?: string; message: string; status?: number } | null }> {
  let last: { code?: string; message: string; status?: number } | null = null;
  for (let i = 0; i < attempts; i++) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (!error) return { error: null };
    last = { code: error.code, message: error.message, status: error.status };
    if (error.code !== "mfa_ip_address_mismatch") break;
  }
  return { error: last };
}
