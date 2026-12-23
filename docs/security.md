# Bezpieczeństwo FPV HUB

## Zasady

1. **Autoryzacja jest w bazie.** Każda tabela w `public` ma RLS (test `00_rls_enabled` pilnuje tego automatycznie).
   Ukrywanie elementów interfejsu jest wyłącznie kosmetyczne.
2. **Role poza profilem.** `profiles` nie zawiera ról ani uprawnień. Role podwyższone (`owner`, `moderator`) są w `user_roles`;
   brak wpisu oznacza zwykłego użytkownika.
3. **Klucz `service_role` nigdy w przeglądarce.** Aplikacja web używa wyłącznie klucza `anon`/publishable (publiczny z założenia).
   `service_role` jest potrzebny tylko w skrypcie `scripts/owner.mjs` (uruchamianym lokalnie) i ewentualnie w zmiennych serwerowych Vercel.
   Nigdy nie nadawaj mu prefiksu `NEXT_PUBLIC_`.
4. **Funkcje pomocnicze w schemacie `private`**, który nie jest wystawiony przez API (test API to sprawdza).

## Role i uprawnienia

| Operacja | user | moderator | owner |
|---|---|---|---|
| Edycja/usuwanie własnych treści | ✅ | ✅ | ✅ |
| Edycja cudzego profilu, nadanie sobie roli | ❌ | ❌ | ❌ |
| Blokada zwykłego użytkownika (`admin_ban_user`) | ❌ | ✅ z MFA | ✅ z MFA |
| Blokada moderatora | ❌ | ❌ | ✅ z MFA |
| Nadanie / odebranie roli moderatora (`admin_set_role`) | ❌ | ❌ | ✅ z MFA |
| Ukrycie / usunięcie cudzej treści (`mod_set_*_hidden`, `mod_delete_content`) | ❌ | ✅ z MFA (bez treści ownera) | ✅ z MFA |
| Wyczyszczenie profilu (`mod_reset_profile`) | ❌ | ✅ z MFA (tylko zwykli użytkownicy) | ✅ z MFA (poza własnym) |
| Obsługa zgłoszeń (`mod_resolve_report`), aktualności (`news_items`) | ❌ | ✅ z MFA (aktualności: własne) | ✅ z MFA |
| Katalog komponentów, kategorie komponentów i artykułów | ❌ | ❌ | ✅ z MFA |
| Odczyt `admin_audit_log` | ❌ | ❌ | ✅ z MFA |
| Nadanie / odebranie roli owner, usunięcie lub blokada konta ownera | ❌ | ❌ | ❌ (tylko procedura bootstrap/recovery) |

„Z MFA” = sesja `aal2` (hasło + kod TOTP), sprawdzane w bazie przez `private.is_aal2()` na podstawie claimu `aal` w JWT.
MFA jest wymagane od całego zespołu (owner i moderatorzy): bez niego operacje administracyjne zwracają błąd `MFA (aal2) required`.

### Mechanizmy w bazie (`supabase/migrations/20261216100000_security_foundation.sql`)

- `user_roles`: brak polityk INSERT/UPDATE/DELETE i odebrane uprawnienia `anon`/`authenticated` (podwójna blokada).
  Unikalny indeks gwarantuje jednego ownera.
- Trigger `protect_owner_role`: rola `owner` nie może być nadana, zmieniona ani usunięta przez żadną ścieżkę poza funkcjami
  `bootstrap_owner` / `recover_owner` (flaga transakcyjna `fpv.allow_owner_change`).
- Trigger `protect_owner_profile`: profilu ownera nie da się usunąć, co blokuje też usunięcie konta w `auth.users` (kaskada).
  Celowe: nawet przypadkowe usunięcie w panelu Supabase się nie powiedzie. Najpierw trzeba przenieść rolę (`recover_owner`).
- Trigger `protect_owner_ban`: konta ownera nie można zablokować.
- `profiles`: aktualizacja tylko własnego wiersza (i nie przy aktywnej blokadzie), uprawnienia kolumnowe (bez `id`, `created_at`),
  brak INSERT/DELETE dla użytkowników (profil tworzy trigger przy rejestracji).
- Storage `avatars`: publiczny odczyt, zapis/usuwanie tylko w folderze `<uid>/`, limit 2 MB, tylko `image/webp|jpeg|png`.

### Społeczność (`supabase/migrations/20261217100000_community.sql`)

| Tabela | Odczyt | Zapis |
|---|---|---|
| `posts` | opublikowane i nieukryte: wszyscy; szkice i ukryte: autor; wszystko: staff | autor (bez zablokowanych); liczniki, ukrycie, daty ustawia baza (uprawnienia kolumnowe + trigger) |
| `post_media` | jak post | tylko do własnego **szkicu**; trigger sprawdza ścieżkę `<autor>/<post>/…`, typ (WebP / MP4, WebM, MOV), limit 4 zdjęć + 1 filmu i istnienie pliku autora w storage |
| `comments` | na widocznych postach; ukryte: autor i staff | autor, tylko pod opublikowanymi i nieukrytymi postami; odpowiedź na odpowiedź trafia pod komentarz główny |
| `reactions` | publiczne (na widocznych treściach) | jedna reakcja na treść na użytkownika, tylko własna |
| `follows` | publiczne | tylko jako siebie, nie siebie samego |
| `bookmarks` | tylko właściciel | tylko właściciel |
| `reports` | zgłaszający i staff | zgłoszenie: zalogowany (nie na siebie, bez duplikatu otwartego); status zmienia tylko RPC moderacji |
| `notifications` | tylko odbiorca | tworzą wyłącznie triggery; odbiorca może tylko oznaczyć jako przeczytane albo usunąć |

Moderacja przez RPC `mod_set_post_hidden`, `mod_set_comment_hidden`, `mod_resolve_report`: rola staff + sesja **aal2**,
wpis w audit logu, powiadomienie autora; moderator nie moderuje treści ownera. Interfejs moderacji: Etap 7.

Storage `post-media`: publiczny odczyt; wysyłka tylko do folderu własnego szkicu, maks. 5 plików na post i 30 na dobę,
20 MB na plik, typy z listy. Usunięcie posta w aplikacji usuwa też jego pliki.

## Audit log

`admin_audit_log` zapisuje: kto (`actor_id`, `actor_role`), co (`action`), na czym (`target_table`, `target_id`),
kiedy (`created_at`) oraz stan przed/po (`old_data`, `new_data`).

- Zapis wyłącznie przez triggery (`user_roles`, `account_bans`) i funkcje bootstrap/recovery.
- **Tylko do dopisywania:** triggery blokują `UPDATE`, `DELETE` i `TRUNCATE` dla wszystkich, łącznie z ownerem i `service_role`.
- Odczyt: owner z sesją `aal2` (oraz `service_role` do celów awaryjnych).

## Pierwszy owner (jednorazowo)

1. Zarejestruj się w aplikacji swoim kontem (adresem, którego będziesz używać jako właściciel).
2. W panelu Supabase: **Authentication → Users**, znajdź konto i skopiuj **User UID**.
3. Nadaj rolę jednym ze sposobów:
   - **SQL Editor** w panelu Supabase (najprościej, bez klucza w terminalu):
     ```sql
     select public.bootstrap_owner('TWÓJ-UUID');
     ```
   - albo lokalnie skryptem (klucz `service_role` tylko w zmiennych środowiskowych, nigdy w pliku w repo):
     ```bash
     SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<secret> OWNER_USER_ID=<uuid> pnpm owner:bootstrap
     ```
4. Zaloguj się, wejdź w **Ustawienia → Bezpieczeństwo**, włącz MFA, a potem **dodaj drugie urządzenie** (zapasowe).
5. Wyloguj się i zaloguj ponownie z kodem: dopiero sesja `aal2` odblokowuje operacje administracyjne.

Ponowne wywołanie `bootstrap_owner` jest odrzucane, gdy owner już istnieje. Każde wywołanie trafia do audit logu.

## Odzyskiwanie dostępu ownera

Supabase Auth nie oferuje kodów zapasowych TOTP. Zamiast nich:

1. **Zapobieganie:** dwa zweryfikowane urządzenia TOTP (np. telefon + menedżer haseł). Utrata jednego nie blokuje konta.
   Konto dashboardu Supabase zabezpiecz osobnym MFA: to ono jest „kluczem awaryjnym”.
2. **Utrata hasła:** „Nie pamiętasz hasła?” na stronie logowania (link e-mail), potem logowanie z kodem TOTP.
3. **Utrata wszystkich urządzeń TOTP:**
   1. Zaloguj się do panelu Supabase (z jego własnym MFA).
   2. **Authentication → Users →** konto ownera **→ Remove MFA factors** (usunięcie czynników).
   3. Zaloguj się w aplikacji hasłem i od razu włącz MFA ponownie (dwa urządzenia).
4. **Utrata dostępu do konta (np. e-maila) lub przekazanie roli innej osobie:**
   1. Nowa osoba rejestruje konto w aplikacji; skopiuj jej UUID.
   2. SQL Editor: `select public.recover_owner('NOWY-UUID');` albo `pnpm owner:recover` z `OWNER_USER_ID=<nowy uuid>`.
   3. Funkcja przenosi rolę (stary owner traci ją automatycznie), zdejmuje ewentualną blokadę z nowego konta
      i zapisuje wpis `owner.recover` z poprzednim ownerem w audit logu.
   4. Nowy owner włącza MFA (pkt 4–5 procedury pierwszego ownera).

## Dane wejściowe i treści użytkowników

- Walidacja zod w `packages/core` (te same reguły co ograniczenia `CHECK` w bazie); komunikaty to klucze tłumaczeń.
- React escapuje tekst; aplikacja nie używa `dangerouslySetInnerHTML` dla treści użytkowników (test e2e sprawdza próbę XSS w bio).
  Posty i komentarze to zwykły tekst; linkowane są tylko adresy http(s) (`rel="nofollow ugc noopener"`).
  Markdown (Etap 6) będzie renderowany z sanitizacją.
- Przekierowania po logowaniu tylko na ścieżki względne (`safeRedirectPath`, testy jednostkowe dla `//evil.com` itd.).
- Komunikaty logowania, rejestracji i resetu hasła nie ujawniają, czy konto istnieje.
- Awatary: kompresja w przeglądarce do 512 px WebP (usuwa EXIF, w tym GPS), limit typów i rozmiaru w aplikacji i w buckecie.
- Nagłówki: CSP (origin Supabase dopisywany z env), `X-Frame-Options: DENY`, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.

## MFA a zmiana adresu IP

Supabase odrzuca weryfikację kodu, gdy wyzwanie (challenge) i weryfikacja przyszły z różnych adresów IP
(`mfa_ip_address_mismatch`), np. przy przełączeniu Wi-Fi ↔ LTE albo za proxy z wieloma adresami.
`verifyTotp` (`packages/db`) tworzy wtedy nowe wyzwanie i ponawia weryfikację (do 5 prób); jeśli to nie pomoże,
użytkownik widzi komunikat o zmianie sieci zamiast mylącego „zły kod”. Zły kod nigdy nie jest ponawiany.

### Buildy i baza komponentów (`supabase/migrations/20261218100000_builds_components.sql`)

| Tabela | Odczyt | Zapis |
|---|---|---|
| `component_categories`, `components` | publiczny (nieaktywne kategorie: staff) | wyłącznie **owner z sesją aal2** (MFA); każda zmiana w audit logu; ocena i liczba opinii liczone przez bazę |
| `affiliate_links` | publiczny tylko dla aktywnych linków | owner z MFA (fundament, bez integracji) |
| `component_reviews` | publiczny (ukryte: autor i staff) | jedna opinia na komponent na użytkownika, tylko własna |
| `builds` | opublikowane i nieukryte: wszyscy; szkice i ukryte: autor; wszystko: staff | autor; koszt, liczniki, `is_demo`, data publikacji ustawiane przez bazę |
| `build_components` | jak build | tylko we własnym buildzie, maks. 30 części |
| `build_media` | jak build | własny build, maks. 4 zdjęcia, ścieżka `<autor>/<build>/…`, plik musi istnieć |
| `build_ratings` | **tylko własna ocena** (publiczna jest średnia w `builds`) | nie własny build i nie szkic |

Kopiowanie: RPC `copy_build` (tworzy szkic użytkownika). Moderacja: `mod_set_build_hidden`, `mod_set_review_hidden`
(staff + aal2, audit log). Komentarze, zapisane i zgłoszenia obejmują też buildy (zgłoszenia także opinie).
Storage `build-media`: publiczny odczyt, 2 MB, WebP/JPEG, wysyłka tylko do folderu własnego buildu, maks. 8 plików na build i 30 na dobę.

### Baza wiedzy i miejscówki (`supabase/migrations/20261219100000_knowledge_spots.sql`)

| Tabela | Odczyt | Zapis |
|---|---|---|
| `article_categories` | publiczny (nieaktywne: staff) | owner z MFA, audit log |
| `articles` | opublikowane: wszyscy; szkice: staff | **staff w sesji aal2** (`private.is_staff_mfa()`); moderator tylko własne, owner wszystkie; `is_demo`, liczniki i data publikacji ustawiane przez bazę; każda zmiana w audit logu |
| `spots` | nieukryte: wszyscy; ukryte: autor i staff | autor (bez blokady konta), 10 / dobę; pozycja publiczna, oceny i liczniki tylko przez bazę |
| `spot_locations` | **wyłącznie autor** (także staff jej nie widzi; anon nie ma nawet uprawnienia SELECT) | autor |
| `spot_media` | jak miejscówka | własna miejscówka, maks. 4, ścieżka `<autor>/<miejscówka>/…`, plik musi istnieć |
| `spot_ratings` | tylko własna ocena (publiczna jest średnia) | nie własna miejscówka, nie ukryta |

Prywatność lokalizacji: dokładne współrzędne są w osobnej tabeli `spot_locations`. Publiczna pozycja (`spots.public_lat/lng`)
jest liczona przez trigger: dokładna albo, domyślnie, zaokrąglona do siatki 0,02° × 0,03° (ok. 2 km, punkt może być do ~1,5 km
od miejsca). Strona szczegółów pobiera dokładną pozycję tylko dla autora, więc współrzędne nie trafiają do HTML innych osób (test e2e).
Zdjęcia są kompresowane w przeglądarce, co usuwa metadane EXIF (w tym GPS).

Markdown artykułów: własny parser (`packages/core/src/markdown`) zwraca drzewo renderowane jako elementy React, bez
`dangerouslySetInnerHTML`. HTML w treści jest zwykłym tekstem; linki tylko `http(s)`, `mailto` i ścieżki względne
(zewnętrzne z `rel="noopener noreferrer nofollow ugc"`); obrazy tylko z bucketu `article-media` projektu.
Parser ogranicza zasięg wyszukiwania znaczników (ochrona przed złośliwie długimi tekstami).

Moderacja: `mod_set_spot_hidden` (staff + aal2, audit log, ochrona treści ownera, powiadomienie autora);
komentarze, zapisane i zgłoszenia obejmują artykuły i miejscówki (zgłoszenia: miejscówki).
Storage `spot-media`: jak `build-media`. Storage `article-media`: wysyłka tylko staff z MFA do własnego folderu, 50 / dobę;
usuwanie własnych plików zawsze dozwolone. Usunięcie artykułu usuwa jego nieużywane gdzie indziej obrazy.

### Panel admina (`supabase/migrations/20261220100000_admin_moderation.sql`, `/admin`)

Panel to tylko interfejs: każdy odczyt danych wrażliwych i każda operacja przechodzi przez RLS albo funkcję RPC
z `private.require_staff_mfa`. Strony panelu: osoba bez roli dostaje 404, anonim trafia do logowania, staff bez MFA widzi
prośbę o potwierdzenie kodu (strona nie pobiera żadnych danych). Sekcje ownera (komponenty, kategorie, audit log) zwracają
moderatorowi 404, a zapis i tak blokuje RLS (`private.is_owner_mfa()`).

| Funkcja / tabela | Zasady |
|---|---|
| `mod_delete_content(type, id, reason)` | post, komentarz, build, opinia, miejscówka; staff + aal2; moderator nie usuwa treści ownera; powód 3–500 znaków; pełna kopia wiersza (bez publicznej pozycji miejscówki) w audit logu; autor dostaje powiadomienie `removed`; zwraca ścieżki plików, które aplikacja usuwa przez Storage API |
| `mod_reset_profile(user, reason)` | czyści nazwę wyświetlaną, opis, lokalizację i awatar; nie dotyczy ownera ani własnego konta; moderator tylko wobec zwykłych użytkowników; audyt ze starymi wartościami |
| `admin_overview()` | liczniki panelu i rozmiar bazy/plików (limity planu Free); tylko staff + aal2 |
| `news_items` | aktualności na dashboardzie: odczyt opublikowanych dla wszystkich, szkice tylko staff; zapis staff + aal2 (moderator edytuje i usuwa własne, owner wszystkie); link tylko `https://`; audyt każdej zmiany |
| `notifications.type = 'removed'` | tworzone wyłącznie przez funkcje moderacji (użytkownicy nie mają INSERT na powiadomieniach) |
| Storage | polityki `content media: staff with MFA reads/deletes` w bucketach `post-media`, `build-media`, `spot-media`, `avatars`: staff z MFA może usunąć pliki usuniętych treści; wysyłanie bez zmian (tylko do własnych folderów) |

Blokady kont (`admin_ban_user`: 1, 7, 30, 365 dni albo na stałe) i role moderatorów (`admin_set_role`) działają jak w Etapie 2.
Panel nie pobiera adresów e-mail użytkowników.

### Powiadomienia na telefon (`supabase/migrations/20261229100000_push_subscriptions.sql`, `supabase/functions/push`)

- `push_subscriptions`: każdy widzi i usuwa tylko własne urządzenia; zapis wyłącznie przez RPC `save_push_subscription` (maks. 10 urządzeń).
  Adres urządzenia musi należeć do Google, Apple, Mozilli lub Microsoftu, więc funkcja nie wyśle żądania gdzie indziej (SSRF).
- Edge Function `push` przyjmuje tylko wywołania z sekretem `x-push-secret`, który zna baza (Vault). `service_role` jest w niej
  dostępny jako zmienna serwerowa Supabase i służy wyłącznie do `push_payload` i `push_forget`.
- Klucz prywatny VAPID jest tylko w sekretach funkcji; w repozytorium jest klucz publiczny (jawny z założenia).
- Treść powiadomienia jest szyfrowana dla konkretnego urządzenia (RFC 8291); serwer Google/Apple jej nie odczyta.
- Wylogowanie usuwa urządzenie z konta. Błąd wysyłki nigdy nie blokuje zapisu komentarza.

### Rangi (`supabase/migrations/20261230100000_ranks.sql`)

- `profiles.points` jest publiczne, ale użytkownik nie ma prawa zapisu tej kolumny; liczą ją wyłącznie triggery (`private.refresh_points`).
- Ranga nie daje żadnych uprawnień; role są osobno w `user_roles`.
- Reakcje i oceny własnych treści oraz kopie cudzych buildów nie dają punktów; dzienne limity ograniczają spam.
- Powiadomienie o awansie tworzy tylko baza, najwyżej raz dla każdej rangi.

### Wiadomości prywatne (`supabase/migrations/20270104100000_private_messages.sql`)

- Wiadomość czytają tylko nadawca i odbiorca (RLS). Moderator i owner nie mają do nich dostępu w aplikacji, także z MFA. Nie jest to szyfrowanie end-to-end: treść leży w bazie, więc technicznie widzi ją osoba z dostępem do projektu Supabase.
- Wysyłka tylko przez `send_message`: konto bez blokady, 20 wiadomości na minutę, 300 na dobę, 15 nowych osób na dobę. Zablokowanie osoby (`user_blocks`) działa w obie strony.
- Zgłoszenie (`report_message`) może wysłać tylko odbiorca; moderacja dostaje kopię wyłącznie zgłoszonej wiadomości (`reports.evidence`).
- Powiadomienie na telefon nie zawiera treści. Nadawca nie ma dostępu do daty przeczytania.

### Wspólne loty (`20270105100000_crew.sql`, `20270105110000_crew_distance.sql`)

- Dobrowolne: brak wpisu w `crew_profiles` = nikt nic nie widzi; wyłączenie usuwa wpis. Miasto z pola „Lokalizacja” to tylko podpowiedź w formularzu.
- Zapisujemy miejscowość z listy (`cities`, GeoNames, CC BY 4.0), nigdy GPS ani adres. Odległość liczona jest między środkami miejscowości.
- Cudze wpisy tylko przez `crew_nearby` i `crew_city`: wyłącznie dla zalogowanych, bez kont zablokowanych przez moderację i osób zablokowanych w dowolną stronę.
- Wyczyszczenie profilu przez moderację usuwa też wpis z notatką.

### Oznaczenia użytkowników (`supabase/migrations/20270102100000_mentions.sql`)

- Kolumnę `mentions` w postach i komentarzach wypełnia wyłącznie trigger (użytkownicy nie mają do niej prawa zapisu), więc nie da się podrobić oznaczenia ani powiadomienia.
- Powiadomienie powstaje dopiero po publikacji, raz na osobę dla danego posta lub komentarza; edycja powiadamia tylko dopisane osoby.
- Limity: 10 osób w jednym tekście, 30 powiadomień na godzinę od jednej osoby (treść publikuje się normalnie).
- Po zmianie nicku lub usunięciu konta stare oznaczenia stają się zwykłym tekstem.

### Powiadomienie o nowym użytkowniku (`supabase/migrations/20261231100000_new_user_notification.sql`)

- Dostaje je tylko konto z rolą `owner`; zawiera publiczny nick, bez e-maila. Najwyżej 20 na godzinę.
- Błąd powiadomienia nie blokuje rejestracji. Konta testowe (`fpvtest-…@example.com`) są pomijane.

### Licznik odwiedzin (`supabase/migrations/20270101100000_visit_stats.sql`)

- Odczyt tylko przez `admin_visit_stats` (owner + aal2); tabele są w schemacie `private`.
- Bez ciasteczek. IP i przeglądarka służą tylko do policzenia skrótu z losową solą dnia; sól i skróty z poprzednich dni są kasowane
  przy pierwszej odwiedzinie nowego dnia. Zapisujemy wyłącznie liczby dzienne, dział strony i rodzaj źródła (bez pełnych adresów).
- `track_visit` jest publiczne, więc liczby są orientacyjne; limity: 5000 osób dziennie, 200 odsłon na osobę.

## Rate limiting

Treści społeczności (triggery w bazie, błąd `P0429` → komunikat „Za dużo działań”):

| Działanie | Limit |
|---|---|
| posty | 10 / godzinę |
| komentarze | 60 / godzinę |
| reakcje | 300 / godzinę |
| obserwowanie | 100 / godzinę |
| zgłoszenia | 20 / dobę |
| pliki postów | 5 na post, 30 / dobę |
| buildy | 20 / dobę |
| oceny buildów | 300 / godzinę |
| opinie o komponentach | 30 / dobę |
| zdjęcia buildów | 8 na build, 30 / dobę |
| miejscówki | 10 / dobę |
| oceny miejscówek | 300 / godzinę |
| zdjęcia miejscówek | 8 na miejscówkę, 30 / dobę |
| obrazy artykułów (staff) | 50 / dobę |

Logowanie i konta, bez płatnych usług: wbudowane limity Supabase Auth (logowanie, rejestracja, e-maile, weryfikacja MFA) konfigurowane w panelu:
**Authentication → Rate Limits**. Aplikacja pokazuje użytkownikowi komunikat „Zbyt wiele prób”.
Uwaga: wbudowany serwer e-mail Supabase ma bardzo niski limit wysyłki; do produkcji warto podpiąć darmowe SMTP (decyzja właściciela).

## Testy bezpieczeństwa

| Polecenie | Co sprawdza | Gdzie |
|---|---|---|
| `pnpm test:db` | 362 asercje pgTAP: RLS wszędzie, user/moderator/owner, MFA, audit log, ochrona ownera, społeczność (posty, media, komentarze, reakcje, zgłoszenia, powiadomienia, limity, moderacja), buildy i katalog (zapis tylko owner+MFA, koszt, zdjęcia, oceny, opinie, kopiowanie, limity), baza wiedzy (pisanie tylko staff+MFA, szkice, `is_demo`) i miejscówki (dokładna lokalizacja tylko dla autora, zaokrąglenie, oceny, zdjęcia, moderacja, limity), panel admina (usuwanie treści i czyszczenie profilu tylko staff+MFA, ochrona ownera i staff, audyt z kopią, powiadomienia, aktualności, pliki dla staff z MFA) | lokalny PostgreSQL + warstwa zgodności Supabase |
| `pnpm test:db:remote` | te same testy pgTAP na prawdziwym projekcie; każdy plik w transakcji zakończonej wycofaniem | projekt Supabase (Management API) |
| `pnpm test:api` | bezpośrednie zapytania REST/RPC/Storage z kluczem publishable (bez UI), m.in. funkcje moderacji i dane panelu niedostępne dla anonima, użytkownika i staff bez MFA, brak usuwania cudzych plików; konta testowe tworzone i usuwane przez Management API | projekt Supabase |
| `pnpm test:e2e` | walidacja rejestracji, logowanie, profil, XSS w bio i w postach, awatar (WebP w folderze użytkownika), MFA z prawdziwym TOTP, logowanie z kodem, wylogowanie; społeczność dwóch użytkowników: post ze zdjęciem, reakcja, komentarz i odpowiedź, obserwowanie, zapisane, zgłoszenie, powiadomienia, edycja, filtry, wyszukiwanie, usunięcie z plikami; zdjęcia bez kodowania WebP (symulacja Safari na iPhonie) zapisywane jako JPEG; buildy: katalog i filtry, build z częścią z bazy i własną + zdjęcie, filtry, ocena, komentarz, zapis, kopia, porównanie, opinia o komponencie, usunięcie z plikami; Tech Lab: wyniki kalkulatorów, walidacja danych, widoczne założenia, wczytanie buildów; baza wiedzy: poradniki redakcji, filtry, wyszukiwarka, ostrzeżenie przy przepisach, edytor tylko dla redakcji po włączeniu MFA, Markdown bez wykonywania HTML/JS, obraz, komentarz, zapis, usunięcie z obrazem; miejscówki: zastrzeżenie o legalności, dodanie z ukrytą lokalizacją i zdjęciem, brak dokładnych współrzędnych w HTML dla innych, ocena, komentarz, zapis, zgłoszenie, filtry, usunięcie z plikami; panel admina: anonim → logowanie, użytkownik → 404, moderator bez MFA → prośba o kod, sekcje ownera → 404, ukrycie zgłoszonej treści i zamknięcie zgłoszenia (audit log, post znika publicznie), usunięcie komentarza i posta ze zdjęciem (plik znika, autor dostaje powiadomienie), blokada 7 dni i odblokowanie, wyczyszczenie profilu, brak przycisków wobec staff, aktualność z walidacją linku widoczna na dashboardzie | aplikacja + projekt Supabase |

Uruchamianie testów na projekcie: `SUPABASE_ACCESS_TOKEN=<token> ./scripts/with-supabase-env.sh pnpm test:api`
(skrypt czyta URL i klucz publishable z `apps/web/.env.local`). Konta testowe mają adresy `fpvtest-…@example.com`
i są usuwane po każdym uruchomieniu (razem z ich plikami w storage i zgłoszeniami).

## Migracje

`SUPABASE_ACCESS_TOKEN=<token> ./scripts/with-supabase-env.sh pnpm db:migrate` wgrywa brakujące pliki z `supabase/migrations`
przez Management API, każdy w jednej transakcji, z historią w `supabase_migrations.schema_migrations` (zgodną z Supabase CLI).
