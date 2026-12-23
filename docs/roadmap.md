# Roadmapa FPV HUB

| Etap | Zakres | Status |
|---|---|---|
| 1 | Monorepo, motyw (tokeny), dashboard, nawigacja mobilna/tablet/desktop, i18n (PL, EN za flagą), manifest PWA | ✅ |
| 2 | Supabase: Auth, profile, migracje, RLS, `user_roles`, audit log, MFA ownera, testy uprawnień | ✅ (owner z MFA ustawiony 2026-12-17) |
| 3 | Community: posty (zdjęcia, film), komentarze z odpowiedziami, reakcje, obserwowanie, zapisane, zgłoszenia, powiadomienia, wyszukiwanie użytkowników, filtry | ✅ (obsługa zgłoszeń i moderacja w panelu admina od Etapu 7) |
| 4 | Buildy, baza komponentów, wyszukiwarka, porównywarka | ✅ (dane przykładowe oznaczone; dodawanie komponentów i kategorii w panelu admina od Etapu 7; `affiliate_links` tylko fundament; osobna tabela `drones` odłożona: build pełni jej rolę) |
| 5 | Tech Lab: kalkulatory w `packages/core` + testy | ✅ (kalkulatory w `packages/core` z testami; liczą w przeglądarce, bez kosztów bazy) |
| 6 | Knowledge Base z CMS, Flight Spots (Leaflet + OSM) | ✅ (14 kategorii, 14 poradników startowych redakcji (oznaczonych jako przygotowane z pomocą AI), edytor Markdown z podglądem i obrazami tylko dla redakcji z MFA; mapa Leaflet + OSM bez klucza, dokładna lokalizacja widoczna tylko dla autora; moderacja miejscówek w panelu admina od Etapu 7) |
| 7 | Panel admina i moderacja | ✅ (`/admin` dla owner/moderator z MFA: przegląd z limitami planu Free, zgłoszenia, ukrywanie i usuwanie treści z plikami, blokady kont, czyszczenie profili, role moderatorów, artykuły, aktualności na dashboard; dla ownera: komponenty, kategorie, audit log tylko do odczytu) |
| 8 | E2E, optymalizacja, service worker, wdrożenie Vercel, dokumentacja | ✅ (produkcja `fpv-hub-woad.vercel.app`; service worker z trybem offline i skrótami w manifeście; Lighthouse: dostępność 100 na kluczowych stronach; CI w GitHub Actions; `docs/deployment.md`) |
| + | Ściąga pilota (`/cheatsheet`) | ✅ (przepisy w pigułce: limity, A1/A2/A3, strefy, obowiązki, zakazy; stan na grudzień 2026, ze źródłami ULC/PAŻP/EASA; wersja do druku/PDF; link w menu i w bazie wiedzy) |
| + | Prawdziwa baza części (`/components`) | ✅ (48 popularnych części w 14 kategoriach ze specyfikacją przepisaną ze strony producenta i linkiem „Źródło”, bez cen i zdjęć; dane przykładowe usunięte; zgłaszanie części przez użytkowników (`/components/submit`, obowiązkowy link https, maks. 10/dobę i 20 oczekujących) z kolejką moderacji `/admin/submissions` — zatwierdza/odrzuca staff z MFA przez RPC `mod_review_component` z wpisem w audit logu i powiadomieniem autora; miniatury: własne ilustracje SVG typu części z kluczowym parametrem albo WŁASNE zdjęcie — owner w panelu, użytkownik przy zgłoszeniu z oświadczeniem; bucket `component-media`, ścieżki tylko przez RPC `set_component_image`) |
| + | Pozyskiwanie użytkowników: podglądy linków, „Udostępnij”, quiz | ✅ (obrazki Open Graph 1200×630 generowane przez serwer strony — `next/og`, czcionka Figtree OFL w `apps/web/assets/og` — dla buildów, części (własna ilustracja, bez zdjęć producentów), poradników, ściągi, quizu i ogólna karta serwisu; tylko dane publiczne (klient anon); przycisk „Udostępnij” (Web Share API, w przeciwnym razie kopiowanie linku) na buildach, częściach, poradnikach, ściądze i wyniku quizu; quiz `/quiz`: 43 pytania A1/A3 + 12 A2, przykładowe, z wyjaśnieniem i odnośnikiem do ściągi, tryby 10 / 40 / A2, próg 75%, bez bazy danych i bez logowania) |
| + | „Zgłoś uwagę” | ✅ (odnośnik w pasku bocznym i w menu „Więcej” na telefonie; formularz `/feedback` (pomysł / błąd / inne, 5–2000 znaków) działa bez konta, dołącza ścieżkę strony źródłowej; tabela `feedback` z RLS: wysyłać mogą wszyscy (zablokowane konta nie), czytać tylko obsługa z MFA; limity 10/dobę na konto i 30/godz. łącznie dla gości; panel admina „Uwagi”: nowe / załatwione, oznacz, przywróć, usuń — z audit logiem) |
| + | Części z buildów rozbudowują bazę części | ✅ (część wpisana w edytorze buildu — nazwa + producent — trafia przy zapisie do bazy części przez RPC `add_build_component`: od razu publiczna, oznaczona „Z buildu”, niezweryfikowana, bez ceny/zdjęcia/specyfikacji; ta sama część (kategoria + producent + nazwa, bez względu na wielkość liter i spacje) nie jest dublowana; limit 30 nowych części na dobę na konto; wyszukiwarka dopasowuje każde słowo do nazwy lub producenta; moderator z MFA usuwa błędne wpisy w „Zgłoszone części” (`mod_delete_build_component`, audit log), owner uzupełnia dane i weryfikuje; usunięcie części z bazy zostawia w buildach nazwę tekstową; 9 części buildu „Lr40 analog” przeniesione jednorazowo 2026-12-18) |
| + | Ceny części z buildów | ✅ (gdy część nie ma ceny katalogowej, karta, strona części, porównanie i strona główna pokazują medianę cen jednostkowych z opublikowanych, nieukrytych buildów — „ok. X · z buildów” z liczbą buildów; RPC `component_build_prices`, szkice i ukryte buildy nie są liczone; w edytorze wybór takiej części podpowiada cenę z buildów) |
| + | „Zainstaluj aplikację” (PWA) | ✅ (odnośnik w pasku bocznym i menu „Więcej”; w Chrome/Edge na Androidzie i komputerze otwiera systemowe okno instalacji (`beforeinstallprompt` przechwytywane od załadowania strony), w pozostałych przeglądarkach prowadzi do `/install` z krokami dla Androida i iPhone’a; ukryty w zainstalowanej aplikacji (tryb standalone); bez sklepów z aplikacjami, 0 zł) |
| + | Lot FPV bez obserwatora (zwolnienie Prezesa ULC) | ✅ (ściąga, checklista, quiz i artykuły bazy wiedzy: zasada UE — obserwator obok pilota; w Polsce zwolnienie od 13.10.2026 do 31.12.2027: do 50 m wysokości, 200 m od pilota w A1/A2, 500 m w A3, strefy nadal obowiązują, odnośnik do ulc.gov.pl; w Tech Lab DJI O4: przy słabym sygnale najpierw rozmycie wokół środka obrazu, potem zatrzymanie lub zerwanie) |
| + | Zmniejszanie filmów przed wysyłką | ✅ (wybór filmu do 1 GB zamiast 20 MB; przeglądarka zmniejsza go do MP4 maks. 1280 px, 30 kl./s, ~18 MB — WebCodecs przez `mediabunny`, bez serwera i opłat; postęp „Zmniejszam film… X%”; mały film w niskiej rozdzielczości idzie bez zmian; e2e z filmem 38 MB 1080p60 generowanym przez ffmpeg) |
| + | Miniaturki filmów | ✅ (przy wysyłce przeglądarka zapisuje klatkę z ok. 1. sekundy jako WebP/JPEG 640 px obok filmu (`post_media.thumb_path`, migracja `20261228100000_video_posters`, limit folderu posta 10 plików); plakat na filmie w poście i miniaturka w „Najnowszych postach”; starsze filmy bez klatki pokazują pierwszą klatkę z pliku (`#t=0.1`)) |
| + | Powitanie i szybkie dodanie drona | ✅ (po rejestracji strona główna zamiast formularza profilu; karta „Zacznij tutaj” z trzema opcjonalnymi krokami i przyciskiem „Pomiń”, zapisanym w danych konta (`user_metadata.onboarding_dismissed`), więc działa na każdym urządzeniu; `/builds/quick`: nazwa i rozmiar, opcjonalnie system wideo i zdjęcie; pola, o które nie pytamy, mają wartość `other`, pokazywaną jako „Inne / nie podano”) |
| + | Powiadomienia na telefon | ✅ (Web Push bez płatnych usług: komentarze, odpowiedzi i nowi obserwujący; włączane osobno na każdym urządzeniu w Ustawienia → Powiadomienia lub z listy powiadomień, nigdy automatycznie; próbne powiadomienie; tabela `push_subscriptions`, pg_net i Edge Function `push`, wdrażana przez `scripts/push-setup.mjs`; reakcje i oceny tylko w aplikacji; iPhone: tylko aplikacja z ekranu początkowego) |
| + | Szybkość na telefonie | ✅ (serwer w Dublinie obok bazy; JavaScript na start 294 → 219 kB: klient Supabase tylko dla zalogowanych (`lib/supabase/lazy.ts`), stałe bez zod w `core/constants`, formularz posta w osobnym pliku; duże działy tekstów tylko w swoich sekcjach (`i18n/client-messages.ts`); zarys listy i pasek od razu po dotknięciu; budżet JS pilnowany w e2e `performance.spec.ts`) |
| + | Rangi za aktywność (`/ranks`) | ✅ (10 rang, tylko ozdoba bez uprawnień; punkty `profiles.points` liczy baza, migracja `20261230100000_ranks`; dzienne limity 50 za własne treści i 60 za uznanie innych; ukryte i usunięte treści tracą punkty; za loty nie ma punktów; odznaka przy nicku, postęp na własnym profilu, powiadomienie o awansie także na telefon; bez tabeli wyników do ok. 10–15 aktywnych osób) |
| + | Powiadomienie o nowym użytkowniku | ✅ (tylko dla właściciela, w aplikacji i na telefonie; dotknięcie otwiera profil nowej osoby; migracja `20261231100000_new_user_notification`) |
| + | Licznik odwiedzin (`/admin/visits`) | ✅ (tylko owner z MFA: osoby i odsłony dziennie, źródła, działy, nowe konta; własny licznik w bazie bez ciasteczek i usług zewnętrznych; w linkach można dodać `?z=tiktok`, `facebook`, `instagram`, `youtube` lub `discord`) |
| + | Lista przed lotem (`/checklist`) | ✅ (28 punktów w 3 sekcjach: przed wyjazdem, przed startem, po locie; zaznaczenia w przeglądarce, wygasają po 12 h, „Nowy lot” z cofnięciem; własne punkty w bazie `checklist_items` — RLS tylko właściciel, maks. 40, limit tempa) |
| + | Oznaczenia użytkowników | ✅ (podpowiedzi nicków po wpisaniu znaku @ w postach i komentarzach, link do profilu, powiadomienie w aplikacji i na telefonie po publikacji; migracja `20270102100000_mentions`) |
| + | Dane zgłoszonych części | ✅ (cena w formularzu zgłoszenia; w panelu cena, liczba sztuk, notatka i build przy częściach z buildów; edycja z wypełnionymi pustymi polami; gotowe wyszukiwania w Google, Zakupach Google i Allegro; automatyczne szukanie linku odłożone, bo wymaga płatnego API; migracja `20270103100000_submission_price`) |
| + | Wiadomości prywatne | ✅ (rozmowy 1:1 z profilu, licznik nieprzeczytanych, powiadomienie na telefon bez treści, blokowanie, zgłaszanie i usuwanie; odświeżanie co 5 s w otwartej rozmowie; migracja `20270104100000_private_messages`) |
| + | Widoczność w wyszukiwarkach | ✅ (`/sitemap.xml` co godzinę: strony stałe, buildy, części, poradniki; bez profili, postów i miejscówek; `/robots.txt`; opisowe tytuły `seo.*`; adres główny (canonical); dane WebSite). Do zrobienia przez właściciela: Google Search Console |
| + | Wspólne loty („Szukam ekipy”) | ✅ `/crew`: miasto z listy, notatka, piloci w promieniu 25/50/100 km lub z całej Polski, przycisk wiadomości, oznaczenie na profilu. Mapa odłożona do ok. 10–15 chętnych |

## Zaplanowane (uzgodnione z właścicielem projektu)

1. **Ściąga bez internetu**: service worker zapisuje `/cheatsheet` (strona statyczna, bez danych użytkownika) do użytku w terenie.
2. **Dziennik lotów**: data, miejscówka, dron z buildów, liczba pakietów, notatki, kraksy; statystyki; dane prywatne z opcją udostępnienia.
3. **Ewidencja pakietów LiPo**: numer pakietu, cykle, data zakupu, przypomnienie o pakiecie naładowanym zbyt długo, pakiety do wycofania; powiązanie z dziennikiem lotów.
4. **Pogoda do latania**: wiatr, porywy, opady, temperatura dla miejscówki (Open-Meteo, bez klucza i bez kosztów); wymaga dopuszczenia hosta w ustawieniach sieci środowiska.
5. **Wydarzenia i wspólne latanie**: ogłoszenia spotkań z zapisami i komentarzami.

## Co będzie wymagało Twoich danych

| Kiedy | Co | Gdzie trafia |
|---|---|---|
| Teraz | dostęp GitHub do repozytorium `fpv-hub` (połączenie konta z Claude) | — |
| Etap 2 | projekt Supabase (Free): `Project URL`, `anon`/publishable key | `apps/web/.env.local` (nie w repo) |
| Etap 2 | `service_role` / secret key | wyłącznie lokalny `.env` serwera i zmienne Vercel, **nigdy** `NEXT_PUBLIC_*` |
| Etap 2 | UUID Twojego konta po pierwszej rejestracji (pierwszy owner) | zmienna serwerowa + jednorazowy skrypt |
| Etap 8 | konto Vercel Hobby połączone z repozytorium | panel Vercel (zrobione) |
| Kiedy zechcesz | konto u dostawcy SMTP (np. darmowy plan Resend/Brevo) — limit 2 e-maili/h w Supabase | Supabase → Authentication → SMTP |
| Przy włączeniu EN | decyzja + przegląd tłumaczeń | `NEXT_PUBLIC_ENABLED_LOCALES=pl,en` w Vercel |
| Aplikacja mobilna | konta deweloperskie Google Play (jednorazowo 25 USD) i Apple (99 USD/rok) | dopiero po Twojej zgodzie |

## Co będzie wymagało Twojej zgody na koszty (nic z tego nie jest teraz włączone)

- **Monetyzacja** (Premium, afiliacje, reklamy, marketplace): regulamin Vercel Hobby dopuszcza tylko użycie niekomercyjne, więc potrzebny będzie Vercel Pro lub inny hosting. Patrz `docs/free-tier-limits.md`.
- **Supabase Pro**: gdy zabraknie 1 GB storage / 5 GB transferu, potrzebne będą backupy, albo projekt nie może być wstrzymywany po tygodniu bezczynności.
- **Domena własna**: obecnie adres `*.vercel.app` (koszt rejestracji domeny, zwykle kilkadziesiąt zł rocznie).
- **Optymalizacja obrazów na serwerze** (dowolne rozmiary, AVIF): Supabase Image Transformations są płatne (plan Pro), a optymalizacja obrazów Vercel ma limit w Hobby. Niepotrzebne na obecnym etapie: miniatury 640 px są zapisywane bezpłatnie przy wysyłce (od 2026-12-17).
- **Asystent AI**: płatne API modeli; na razie tylko interfejs i tabele.
- **Sklepy z aplikacjami** (Expo / React Native): konta deweloperskie Google Play i Apple.

Podstawowe funkcje społecznościowe pozostają zawsze bezpłatne dla użytkowników.

## Fundamenty pod rozwój (bez integracji)

- `packages/core` / `packages/db` współdzielone z przyszłą aplikacją Expo.
- Tabele `subscriptions`, `affiliate_links`, pola `is_demo` / `verified` w komponentach (Etap 2–4).
- Rejestr modułów: nowy moduł bez zmian w nawigacji.
- Nowy język: plik `messages/<kod>.json` + kod w `packages/i18n` + flaga.
