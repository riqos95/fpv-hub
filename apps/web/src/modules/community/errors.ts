/** Mapuje błąd bazy (PostgREST/Postgres) na klucz komunikatu i18n. */
export function communityErrorKey(error: { code?: string | null } | null | undefined, duplicateKey?: string): string {
  switch (error?.code) {
    case "P0429":
      return "community.errors.rateLimited";
    case "42501":
      return "community.errors.notAllowed";
    case "P0403":
      return "community.errors.blocked";
    case "23505":
      return duplicateKey ?? "community.errors.generic";
    default:
      return "community.errors.generic";
  }
}

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };
