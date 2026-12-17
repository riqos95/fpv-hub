# FPV HUB

Platforma społeczności FPV (First Person View) w języku polskim, z architekturą gotową na kolejne języki.

> Status: Etapy 1–7 ukończone (fundament, konta i bezpieczeństwo, społeczność, buildy i baza komponentów, Tech Lab, baza wiedzy i miejscówki, panel admina i moderacja). Plan etapów: [docs/roadmap.md](docs/roadmap.md).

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
| `pnpm test:db` | testy SQL/RLS (pgTAP) na tymczasowym PostgreSQL |
| `pnpm test:db:remote` | testy SQL/RLS na prawdziwym projekcie (zmiany wycofywane) |
| `pnpm test:api` | testy bezpośrednich zapytań do API Supabase |
| `pnpm db:migrate` | wgranie nowych migracji do projektu Supabase |
| `pnpm db:seed` | wgranie danych przykładowych (oznaczone „Przykładowe” / „Szkielet”; usuwanie: `delete from builds where is_demo; delete from components where is_demo; delete from articles where is_demo`) |
| `pnpm check` | typecheck + lint + testy + build |

## Struktura

```
apps/web/          Next.js (App Router) + PWA
packages/core/     logika domenowa bez React/Next (kalkulatory, walidacja, stałe)
packages/db/       typy bazy i zapytania Supabase
packages/i18n/     konfiguracja języków i narzędzia
supabase/          migracje, seed, testy RLS (pgTAP) i testy API
docs/              architektura, bezpieczeństwo, limity darmowych planów, roadmapa
```

Szczegóły: [docs/architecture.md](docs/architecture.md).

## Konfiguracja

Skopiuj `apps/web/.env.example` do `apps/web/.env.local`. Plików `.env*` z sekretami nie commituj (są w `.gitignore`).

Bezpieczeństwo, role i procedura ownera: [docs/security.md](docs/security.md).
