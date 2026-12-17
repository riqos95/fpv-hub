# Architektura FPV HUB

## Monorepo (pnpm workspaces)

| Pakiet | Rola | Zależności |
|---|---|---|
| `apps/web` | Next.js 16 (App Router), React 19, Tailwind 4, next-intl | wszystkie pakiety |
| `packages/core` | logika biznesowa: kalkulatory, walidacja (zod), typy i stałe domenowe | **bez React/Next** |
| `packages/db` | klient Supabase, typy generowane z bazy, zapytania | `core` |
| `packages/i18n` | lista języków, flaga włączania, narzędzia do testów tłumaczeń | brak |

Pakiety są konsumowane jako źródła TypeScript (`transpilePackages` w Next.js), bez osobnego kroku budowania.
Przyszła aplikacja Expo / React Native użyje `core`, `db` i `i18n` bez zmian, z tym samym backendem Supabase.

## Moduły i nawigacja

Rejestr: `apps/web/src/modules/registry.ts`. Każdy wpis określa id, ścieżkę, ikonę, etap, gotowość,
miejsce w dolnej nawigacji mobilnej i odbiorców (`everyone` / `authenticated` / `staff`).

Z rejestru budowane są: boczny pasek (tablet: szyna ikon, desktop: pełny), dolna nawigacja (telefon: 4 pozycje + „Więcej”)
i szuflada „Więcej”. Dodanie modułu:

1. wpis w `MODULES`,
2. trasa `apps/web/src/app/[locale]/<moduł>/page.tsx`,
3. kod modułu w `apps/web/src/modules/<moduł>/`,
4. klucze `modules.<id>.title|description` w `messages/*.json`.

Ukrywanie pozycji menu jest wyłącznie kosmetyczne: **autoryzacja zawsze po stronie bazy (RLS) i serwera**.

Moduły jeszcze niezbudowane pokazują stronę „w przygotowaniu” z numerem etapu, bez atrap formularzy i przycisków.

## i18n

- Trasy `/pl/...` i `/en/...` (`localePrefix: "always"`), proxy next-intl przekierowuje `/` na język z nagłówka przeglądarki.
- Teksty wyłącznie w `apps/web/messages/<język>.json`. ESLint (`i18next/no-literal-string`) blokuje tekst wpisany na sztywno w JSX.
- Test `messages.test.ts` wymusza identyczne klucze we wszystkich językach.
- Flaga `NEXT_PUBLIC_ENABLED_LOCALES` (domyślnie `pl`). Ustawienie `pl,en` włącza angielski bez zmian w kodzie (wymaga ponownego buildu).
- Identyfikatory domenowe (kategorie, systemy wideo, kalkulatory) są niezależne od języka; tłumaczenia dotyczą tylko etykiet.

## Wygląd

Tokeny w `apps/web/src/app/globals.css` (kolory OKLCH, promienie, szerokość paska, wysokość dolnej nawigacji),
zmapowane na klasy Tailwind przez `@theme inline`. Ciemny motyw jest domyślny, `[data-theme="light"]` przygotowany.
Komponenty bazowe w stylu shadcn/ui: `apps/web/src/components/ui/`.

Uwaga: komponenty shadcn/ui są dodawane ręcznie (kopiowane do repo, jak zakłada shadcn), bo CLI shadcn pobiera je z rejestru sieciowego.

## Bezpieczeństwo (warstwa web)

Nagłówki w `next.config.ts`: CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS,
brak `X-Powered-By`. CSP obejmuje domenę Supabase (z env) i kafelki OpenStreetMap.
Szczegóły modelu uprawnień: `docs/security.md` (Etap 2).

## PWA i service worker

- Manifest: `apps/web/src/app/manifest.ts` (ikony 192/512/maskable, `start_url` `/pl`, skróty do Społeczności, Buildów, Tech Lab i Miejscówek).
- Service worker: `apps/web/public/sw.js`, ręcznie napisany (bez bibliotek), rejestrowany tylko w buildzie produkcyjnym
  (`src/components/pwa/service-worker-register.tsx`).
  - Cache-first: `/_next/static/*` (pliki z hashem) i `/icons/*`, maks. 300 wpisów.
  - Nawigacje: zawsze sieć (z navigation preload); bez sieci `/offline.html` (statyczna strona, PL + EN).
  - **HTML nie jest zapisywany w cache** (może zawierać dane zalogowanego użytkownika). Żądania do Supabase i innych domen
    oraz metody inne niż GET omijają service worker.
  - `VERSION` w `sw.js` — podbicie usuwa stare cache przy aktywacji.
- `/sw.js` ma `Cache-Control: no-cache`; CSP zawiera `worker-src 'self'` i `manifest-src 'self'`.

## Wydajność

- Pierwsze zdjęcie na listach (posty, buildy, miejscówki) ładowane od razu z `fetchpriority="high"`, pozostałe leniwie.
- Miniatury 640 px tworzone w przeglądarce przy wysyłce (`compressPostImage(file, { thumbnail: true })` + `uploadImageWithThumb` w `modules/community/media.ts`),
  zapisywane obok oryginału; ścieżka w `thumb_path` (walidowana w bazie: ten sam folder, format, istnienie pliku, właściciel).
  Karty i dashboard używają miniatury, galerie postów — `srcset` (`imageSrcSet` w `@fpv/core`). Usuwanie treści kasuje oba pliki.
- `<link rel="preconnect">` do domeny Supabase (zdjęcia ze Storage).
- Animacja wejścia nie startuje od pełnej przezroczystości (nie opóźnia LCP).
- Lighthouse (telefon, symulowane 4G, lokalny build produkcyjny, 2026-12-17): dostępność 100, SEO 100, best practices 96–100
  na `/pl`, `/community`, `/builds`, `/techlab`, `/knowledge`, `/spots`; wydajność 72–90 — główne ograniczenie to zdjęcia
  w pełnym rozmiarze na listach (patrz `docs/roadmap.md`, optymalizacja obrazów).

## Testy

- `packages/*`: Vitest (logika, i18n).
- `apps/web`: Vitest (rejestr modułów, spójność tłumaczeń), Playwright e2e na buildzie produkcyjnym w 3 profilach: desktop 1440 px, tablet 820 px, telefon (Pixel 7), w tym PWA (manifest, rejestracja service workera, strona offline).
- `supabase/tests`: pgTAP (RLS, uprawnienia, funkcje) lokalnie i na prawdziwym projekcie (z wycofaniem zmian) oraz testy bezpośrednich zapytań do API.
- CI: `.github/workflows/ci.yml` (GitHub Actions, bez sekretów).
