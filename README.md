# FPV HUB

Platforma społeczności FPV (First Person View) w języku polskim, z architekturą gotową na kolejne języki.

> Status: Etapy 1–8 ukończone (fundament, konta i bezpieczeństwo, społeczność, buildy i baza komponentów, Tech Lab, baza wiedzy i miejscówki, panel admina i moderacja, testy e2e, optymalizacja, PWA z trybem offline, wdrożenie). Produkcja: https://fpv-hub-woad.vercel.app. Plan i dalszy rozwój: [docs/roadmap.md](docs/roadmap.md).

## Szybki start

Wymagania: Node.js ≥ 20.9 (zalecany 22), pnpm 10.

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # uzupełnij adres i klucz anon Supabase
pnpm dev                # http://localhost:3000 → przekierowanie na /pl
```

Bez danych Supabase aplikacja też się uruchomi (dashboard, Tech Lab, nawigacja), a funkcje kont pokażą komunikat o braku konfiguracji.

Testy bazy lokalnie (`pnpm test:db`) wymagają PostgreSQL 16 + pgTAP (`apt install postgresql-16-pgtap libtap-parser-sourcehandler-pgtap-perl`).
Testy e2e wymagają przeglądarki Playwright (`pnpm --filter @fpv/web exec playwright install chromium`) i wcześniejszego `pnpm build`.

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
| `pnpm db:seed` | wgranie katalogu części (prawdziwe produkty ze źródłem, `supabase/seed/10_components_catalog.sql`) i poradników redakcji (`is_demo`, „Poradnik redakcji”; usuwanie: `delete from articles where is_demo`) |
| `pnpm check` | typecheck + lint + testy + build |
| `pnpm db:types` | regeneracja typów bazy (`packages/db/src/types.generated.ts`) |
| `pnpm owner:bootstrap` / `owner:recover` | jednorazowe nadanie / odzyskanie roli ownera (lokalnie, klucz `service_role` tylko w zmiennej środowiskowej) |

Testy uruchamiają się automatycznie w GitHub Actions przy każdym pushu (`.github/workflows/ci.yml`): typecheck, lint, testy jednostkowe, build, e2e (bez bazy) i pgTAP.
Testy wymagające prawdziwego projektu (`test:api`, `test:db:remote`, e2e z logowaniem) uruchamia się lokalnie z `scripts/with-supabase-env.sh`.

## Struktura

```
apps/web/          Next.js (App Router) + PWA
packages/core/     logika domenowa bez React/Next (kalkulatory, walidacja, stałe)
packages/db/       typy bazy i zapytania Supabase
packages/i18n/     konfiguracja języków i narzędzia
supabase/          migracje, seed, testy RLS (pgTAP) i testy API
docs/              architektura, bezpieczeństwo, wdrożenie, limity darmowych planów, roadmapa
.github/workflows/ CI (GitHub Actions)
```

Szczegóły: [docs/architecture.md](docs/architecture.md).

## Konfiguracja

Skopiuj `apps/web/.env.example` do `apps/web/.env.local`. Plików `.env*` z sekretami nie commituj (są w `.gitignore`).

| Zmienna | Gdzie | Opis |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `.env.local`, Vercel | adres projektu Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `.env.local`, Vercel | klucz publiczny (dostęp chroni RLS) |
| `NEXT_PUBLIC_ENABLED_LOCALES` | `.env.local`, Vercel | `pl` lub `pl,en` |
| `NEXT_PUBLIC_SITE_URL` | opcjonalnie | adres w linkach e-mail |
| `SUPABASE_ACCESS_TOKEN` | tylko powłoka (skrypty `db:*`, testy) | token Management API — nigdy w aplikacji |

Klucz `service_role` nie jest używany przez aplikację web i nie może trafić do `NEXT_PUBLIC_*`.

Wdrożenie krok po kroku: [docs/deployment.md](docs/deployment.md).

Bezpieczeństwo, role i procedura ownera: [docs/security.md](docs/security.md).
