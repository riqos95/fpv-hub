/**
 * Mapowanie błędów Supabase Auth na klucze komunikatów (auth.errors.*).
 * Celowo ogólne: nie ujawniamy, czy dany e-mail ma konto.
 */
export type AuthErrorKey =
  | "invalidCredentials"
  | "emailNotConfirmed"
  | "rateLimited"
  | "weakPassword"
  | "mfaFailed"
  | "mfaNetworkChanged"
  | "sessionExpired"
  | "samePassword"
  | "notConfigured"
  | "unknown";

export function mapAuthError(error: { code?: string; status?: number; message?: string } | null | undefined): AuthErrorKey {
  if (!error) return "unknown";
  switch (error.code) {
    case "invalid_credentials":
    case "user_not_found":
      return "invalidCredentials";
    case "email_not_confirmed":
      return "emailNotConfirmed";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
    case "over_sms_send_rate_limit":
      return "rateLimited";
    case "weak_password":
      return "weakPassword";
    case "mfa_ip_address_mismatch":
      return "mfaNetworkChanged";
    case "mfa_verification_failed":
    case "mfa_challenge_expired":
    case "mfa_factor_not_found":
      return "mfaFailed";
    case "session_not_found":
    case "session_expired":
    case "refresh_token_not_found":
      return "sessionExpired";
    case "same_password":
      return "samePassword";
  }
  if (error.status === 429) return "rateLimited";
  return "unknown";
}
