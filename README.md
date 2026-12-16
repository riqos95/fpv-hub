# FPV HUB

Platforma społeczności FPV (First Person View) w języku polskim, z architekturą gotową na kolejne języki.

> Status: **Etap 1** (monorepo, motyw, dashboard, nawigacja, i18n, manifest PWA). Plan etapów: [docs/roadmap.md](docs/roadmap.md).

## Szybki start

Wymagania: Node.js ≥ 20.9 (zalecany 22), pnpm 10.

```bash
pnpm install
pnpm dev                # http://localhost:3000 → przekierowanie na /pl
```

## Skrypty (z katalogu głównego)

| Polecenie | Opis |
|---|---|
| `pnpm dev` | serwer deweloperski Next.js |
| `pnpm build` | build produkcyjny |
| `pnpm typecheck` | TypeScript (strict) we wszystkich pakietach |
| `pnpm lint` | ESLint (w tym zakaz tekstów na sztywno w JSX) |
| `pnpm test` | testy jednostkowe (Vitest) |
| `pnpm test:e2e` | testy e2e (Playwright, telefon / tablet / desktop) na buildzie produkcyjnym |
| `pnpm check` | typecheck + lint + testy + build |

## Struktura

```
apps/web/          Next.js (App Router) + PWA
packages/core/     logika domenowa bez React/Next (kalkulatory, walidacja, stałe)
packages/db/       klient i typy Supabase (od Etapu 2)
packages/i18n/     konfiguracja języków i narzędzia
supabase/          migracje, seed, testy RLS (od Etapu 2)
docs/              architektura, bezpieczeństwo, limity darmowych planów, roadmapa
```

Szczegóły: [docs/architecture.md](docs/architecture.md).

## Konfiguracja

Skopiuj `apps/web/.env.example` do `apps/web/.env.local`. Plików `.env*` z sekretami nie commituj (są w `.gitignore`).
