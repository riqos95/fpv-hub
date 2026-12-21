# Wdrożenie (Vercel Hobby + Supabase Free)

Koszt: **0 zł**. Adres: `https://fpv-hub-woad.vercel.app` (bez własnej domeny). Wszystkie kroki wymagające
Twoich kont robisz Ty, w panelach Vercel / Supabase. Żaden klucz nie trafia do repozytorium.

## 1. Supabase (raz)

1. Projekt na planie **Free** (istnieje: `btaznizcqzvxjaxpinwy`, region eu-west-1).
2. **Project Settings → API**: skopiuj `Project URL` i klucz `anon` / publishable.
   Klucza `service_role` / secret **nie** kopiuj do Vercel ani do `NEXT_PUBLIC_*` — aplikacja go nie używa.
3. **Authentication → URL Configuration** (ustawione, stan z 2026-12-17):
   - Site URL: `https://fpv-hub-woad.vercel.app`
   - Redirect URLs: `https://fpv-hub-woad.vercel.app/**`, `http://localhost:3000/**`, `http://127.0.0.1:3000/**`.
   - Linki z e-maili na adresach podglądu (Preview) zadziałają dopiero po dopisaniu ich adresu do Redirect URLs.
4. Migracje i dane przykładowe (z sesji deweloperskiej lub lokalnie, z tokenem Management API w zmiennej
   `SUPABASE_ACCESS_TOKEN`): `pnpm db:migrate`, potem opcjonalnie `pnpm db:seed`.

## 2. Vercel (raz)

1. **Add New → Project** → import repozytorium `riqos95/fpv-hub` (plan **Hobby**).
2. **Root Directory**: `apps/web`. Framework: Next.js (wykrywany). Install/Build: domyślne (pnpm z `packageManager`).
3. **Settings → Environment Variables** (Production i Preview):

   | Zmienna | Wartość |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL z Supabase |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | klucz anon / publishable |
   | `NEXT_PUBLIC_ENABLED_LOCALES` | `pl` (później `pl,en`) |
   | `NEXT_PUBLIC_SITE_URL` | opcjonalnie; puste = adres Vercel wykrywany automatycznie |

4. Nie włączaj płatnych dodatków (Speed Insights Pro, Web Analytics Plus, dodatkowe regiony funkcji itp.).
   Plan Hobby nie ma automatycznych opłat — po przekroczeniu limitu projekt jest wstrzymywany, a nie obciążany.

**Region serwera:** `apps/web/vercel.json` ustawia `dub1` (Dublin), tuż obok bazy Supabase (eu-west-1). Domyślny region Vercela
to USA (`iad1`), a wtedy każde zapytanie do bazy leci przez ocean. Jeden wybrany region jest w planie Hobby bez opłat.
Przy przeniesieniu bazy zmień też ten region.

## 3. Codzienny przepływ

- Każda gałąź (`claude/etap-N`) dostaje **podgląd** (Preview) — tam sprawdzasz zmiany.
- Po Twojej zgodzie gałąź jest scalana z `main` → Vercel buduje **Production**.
  Jeśli produkcja nie zaktualizuje się sama: Deployments → ostatni build `main` → **Promote to Production**.
- Migracje bazy wgrywam **przed** scaleniem (są wstecznie zgodne z poprzednią wersją aplikacji).
- GitHub Actions (`.github/workflows/ci.yml`) przy każdym pushu uruchamia typecheck, lint, testy jednostkowe,
  build, e2e (bez bazy) i testy pgTAP na tymczasowym PostgreSQL. Repo jest publiczne, więc minuty są bezpłatne.

## 4. PWA po wdrożeniu

- `/sw.js` jest serwowany z `Cache-Control: no-cache`, więc nowa wersja service workera instaluje się przy
  następnym wejściu. Zmiana zasad cache = podbicie `VERSION` w `apps/web/public/sw.js` (stare cache są kasowane).
- Instalacja: Android/Chrome — menu → „Zainstaluj aplikację”; iPhone/Safari — Udostępnij → „Do ekranu początkowego”.
- Bez internetu nawigacja pokazuje stronę `/offline.html`; po powrocie sieci strona sama się przeładowuje.

### Powiadomienia na telefon

Po zmianie plików w `supabase/functions/push` (klucze tworzą się tylko za pierwszym razem):

```bash
bash scripts/with-supabase-env.sh node scripts/push-setup.mjs
```

Z `--rotate` skrypt tworzy nowe klucze i zmienia `packages/core/src/push-key.ts` (trzeba to wdrożyć);
wszyscy muszą wtedy włączyć powiadomienia ponownie, więc używać tylko po wycieku klucza.
Na iPhonie powiadomienia działają wyłącznie w aplikacji dodanej do ekranu początkowego (iOS 16.4+).

## 5. Kontrola po wdrożeniu

1. `https://fpv-hub-woad.vercel.app/pl` — dashboard, logowanie, dodanie posta ze zdjęciem.
2. DevTools → Application → Service Workers: `sw.js` aktywny; Manifest bez błędów.
3. Panel Supabase → **Usage** oraz `/pl/admin` (przegląd) — zużycie względem limitów planu Free.

## Rozwiązywanie problemów

| Objaw | Przyczyna / rozwiązanie |
|---|---|
| Strona działa, ale „Supabase nie jest skonfigurowany” | brak zmiennych `NEXT_PUBLIC_SUPABASE_*` w Vercel → dodaj i zrób Redeploy |
| Link z e-maila prowadzi na localhost | Site URL / Redirect URLs w Supabase (krok 1.3) |
| Stara wersja po wdrożeniu | odśwież stronę dwukrotnie (nowy service worker przejmuje stronę po przeładowaniu) |
| Build na Vercel nie widzi pakietów `@fpv/*` | Root Directory musi wskazywać `apps/web`, a „Include files outside the root directory” musi być włączone (domyślnie) |
