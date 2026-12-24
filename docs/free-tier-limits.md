# Limity darmowych planów

Sprawdzono: **2026-12-16**. Sprawdzać ponownie przy każdej zmianie planu, przed wdrożeniem (Etap 8) i co kwartał.

## Supabase Free ✅ zweryfikowane w źródłach dokumentacji Supabase

Źródło: oficjalne repozytorium dokumentacji `github.com/supabase/supabase` (gałąź `master`):
`apps/docs/content/guides/platform/billing-on-supabase.mdx`, `cost-control.mdx`, `database-size.mdx`, `upgrading.mdx`,
`guides/storage/uploads/file-limits.mdx`, `packages/shared-data/plans.ts` (dane strony cennika).
Strona supabase.com nie była osiągalna z sieci sesji deweloperskiej, dlatego użyto źródeł z repozytorium.

| Zasób | Limit Free | Wpływ na FPV HUB |
|---|---|---|
| Rozmiar bazy | **500 MB na projekt** (stały dysk 2 GB, bez autoskalowania) | tekst i metadane: wystarczy na długo; po przekroczeniu baza może przejść w tryb **tylko do odczytu** |
| Storage (pliki) | **1 GB** łącznie | najciaśniejszy limit: zdjęcia kompresowane po stronie klienta (WebP lub JPEG na iPhonie, max ~1600 px), wideo bardzo ograniczone |
| Maks. rozmiar pliku | **50 MB** (limit globalny, nie da się podnieść na Free) | wideo: limit w aplikacji niższy (np. 20 MB) + per-bucket |
| Transfer (egress) | **5 GB** + **5 GB** cached egress / miesiąc | paginacja, miniatury, cache; filmy to główne ryzyko |
| Aktywni użytkownicy (MAU) | **50 000** | bez problemu na start |
| Edge Functions | 500 000 wywołań / mies. | jedna funkcja `push`: jedno wywołanie na komentarz, odpowiedź, obserwowanie, awans lub nowe konto (tylko właściciel), i tylko gdy odbiorca włączył powiadomienia. Wysyłka przez Google / Apple / Mozillę jest bezpłatna |
| Realtime | 2 mln wiadomości, **200** jednoczesnych połączeń | powiadomienia: polling lub ostrożne użycie realtime |
| Projekty | **2 aktywne** darmowe projekty (wstrzymane się nie liczą) | 1 projekt produkcyjny + ewentualnie 1 testowy |
| Wstrzymywanie | projekt **wstrzymywany po 1 tygodniu bezczynności**; przywrócenie jednym kliknięciem w dashboardzie przez 1 rok | przed publicznym startem pamiętać o aktywności lub planie płatnym |
| Kopie zapasowe | brak dostępnych codziennych backupów na Free (dostępne od Pro); Supabase zaleca `supabase db dump` | w `docs/` dodamy skrypt eksportu (Etap 8) |
| Przekroczenie limitów | **brak opłat na Free**: e-mail + okres karencji, potem ograniczenie usług wg Fair Use Policy | nie grozi rachunek, grozi blokada / read-only |
| MFA TOTP | w cenie (płatny dodatek dotyczy tylko „Advanced MFA”, np. telefonicznego) | MFA ownera bez kosztów |
| Transformacje obrazów | **niedostępne na Free** | zmiana rozmiaru obrazów po stronie klienta przed uploadem |

## Vercel Hobby ⚠️ częściowo zweryfikowane

vercel.com nie był osiągalny z sieci sesji deweloperskiej. Poniższe dane pochodzą z wyników wyszukiwania na stronach vercel.com
(fragmenty stron „Limits”, „Hobby Plan”, „Fluid compute pricing”, „Terms of Service”), a nie z pełnej lektury dokumentów.
**Do potwierdzenia przez właściciela** na https://vercel.com/docs/limits i https://vercel.com/docs/plans/hobby przed wdrożeniem.

| Zasób | Limit Hobby (wg wyników wyszukiwania) |
|---|---|
| Fast Data Transfer | 100 GB / miesiąc |
| Wywołania funkcji | 1 mln / miesiąc przy Fluid compute (starsze konfiguracje: 100 tys.) |
| Przekroczenie | **brak opłat**; zespół Hobby może zostać **wstrzymany**, zwykle do 30 dni, bez automatycznego wznowienia |

### Użycie komercyjne na Hobby ❗

Regulamin Vercel (Terms of Service) pozwala używać planu Hobby **wyłącznie do celów osobistych / niekomercyjnych**.
Pomoc Vercel wymienia jako komercyjne m.in.: przyjmowanie płatności, reklamy, **strony afiliacyjne**, pracę na zlecenie.
Wytyczne Fair Use definiują użycie komercyjne jako wdrożenie służące korzyści finansowej kogokolwiek zaangażowanego w projekt.

**Konsekwencja dla FPV HUB:** włączenie Premium, linków afiliacyjnych, reklam lub marketplace'u na Vercel Hobby
**prawdopodobnie naruszy regulamin**. Przed monetyzacją: plan Vercel Pro (płatny) albo inny hosting, po Twojej zgodzie na koszty.
Status darowizn na Hobby jest niejasny (dawny zapis o ich dopuszczalności nie jest już widoczny); w razie potrzeby zapytać wsparcie Vercel.

## Stan projektu Supabase FPV HUB (sprawdzone 2026-12-16 przez Management API)

- Projekt `btaznizcqzvxjaxpinwy`, region **eu-west-1 (Irlandia)**, Postgres 17, status ACTIVE_HEALTHY.
- Potwierdzanie e-mail: **włączone** (dobrze dla produkcji).
- ⚠️ **Wbudowana poczta Supabase: limit 2 e-maile na godzinę** (`rate_limit_email_sent = 2`, brak własnego SMTP).
  Każda rejestracja i reset hasła zużywa jeden e-mail, więc przy publicznym starcie to wąskie gardło.
  Rozwiązanie bez kosztów: darmowy plan dostawcy SMTP (np. Resend, Brevo) podpięty w **Authentication → SMTP Settings**.
  To wymaga Twojego konta u dostawcy i (zwykle) własnej domeny nadawcy, dlatego decyzja należy do Ciebie.
- Testy automatyczne tworzą konta bezpośrednio w bazie (bez wysyłki e-maili), więc nie zużywają limitu
  i nie powodują odbić, które mogłyby zablokować wysyłkę z projektu.

## Zasady oszczędnego projektu (wdrażane od Etapu 2)

- Zdjęcia postów: skalowanie w przeglądarce do 1600 px, WebP (zwykle 100–400 KB; Safari na iPhonie nie koduje WebP, więc tam JPEG, zwykle 200–500 KB), maks. 4 na post; awatary 512 px.
- Filmy: maks. 1 na post, wybór pliku **do 1 GB i 2 minut**. Duży film (ponad 8 MB albo powyżej 1280 px) jest
  zmniejszany w przeglądarce przed wysyłką (biblioteka `mediabunny`, WebCodecs — sprzętowy koder urządzenia, 0 zł):
  MP4 maks. 1280 px, 30 kl./s, bitrate dobrany do długości tak, by plik miał do ~18 MB (2 min ≈ 1,1 Mb/s).
  Do storage trafia tylko mała wersja; bucket nadal przyjmuje maks. 20 MB na plik. Gdy przeglądarka nie umie
  zmniejszyć filmu, przyjmowany jest tylko oryginał do 20 MB. ⚠️ To nadal największe ryzyko dla limitów:
  1 GB storage to ok. 55–100 filmów, a każde obejrzenie zużywa transfer (egress 5 GB/mies.,
  np. ok. 280 pełnych odtworzeń 18 MB). Gdy społeczność urośnie, zaproponuję linki do YouTube zamiast hostingu filmów.
- ⚠️ **Incydent 2026-12-22:** transfer z pamięci podręcznej 15,88 GB z 5,5 GB. Ok. 90% to testy e2e, które przy każdym otwarciu listy postów
  pobierały cały film (13 MB), bo `<video preload="metadata">` w praktyce ściąga cały plik. Zmiany: filmy mają `preload="none"`
  (pobierają się dopiero po uruchomieniu), strona główna nie ładuje filmów, a testy blokują filmy i trzymają zdjęcia na dysku (`apps/web/e2e/fixtures.ts`).
  Nie wracać do `metadata`/`auto`. Zużycie transferu widać tylko w panelu Supabase: **Usage**.
- Limity wysyłki w bazie: 5 plików na post i 30 plików na dobę na użytkownika.
- Zdjęcia buildów: te same zasady kompresji, bucket `build-media` z limitem 2 MB na plik, maks. 4 zdjęcia na build (8 plików w folderze), 30 plików na dobę.
- Listy buildów i komponentów: paginacja po 24, koszt i oceny trzymane w tabelach (bez liczenia przy każdym wejściu).
- Obrazy serwowane bezpośrednio z Supabase Storage (bez optymalizacji obrazów Vercel, która ma osobny limit w Hobby).
- Paginacja kursorowa (20 postów), indeksy pod filtry, brak `select *` w listach, liczniki komentarzy i reakcji w tabeli postów.
- Tech Lab: strona statyczna, obliczenia w przeglądarce; baza tylko przy wczytaniu buildu do kalkulatora masy lub kosztu.
- Dashboard generowany statycznie i odświeżany co 60 s (ISR) zamiast przy każdym wejściu.
- Statyczne strony tam, gdzie się da (mniej wywołań funkcji), cache odpowiedzi publicznych.
- Zdjęcia miejscówek: jak buildy (bucket `spot-media`, 2 MB, maks. 4 na miejscówkę, 30 plików na dobę).
- Obrazy artykułów: bucket `article-media` (2 MB, kompresja w przeglądarce, tylko redakcja, 50 na dobę); usunięcie artykułu usuwa jego obrazy.
- Mapa: Leaflet (MIT) + kafelki `tile.openstreetmap.org`, bez klucza i opłat; nie obciążają Supabase ani Vercel.
  Zasady [polityki kafelków OSM](https://operations.osmfoundation.org/policies/tiles/): widoczna atrybucja „© OpenStreetMap”,
  zoom maks. 19, bez pobierania hurtowego i prefetchu, przeglądarka wysyła nagłówek Referer. Kafelki OSM są przeznaczone
  dla umiarkowanego ruchu; przy dużym ruchu (wiele tysięcy użytkowników dziennie) trzeba będzie przejść na innego dostawcę
  kafelków (część ma darmowe progi, ale wymagają klucza i mogą naliczać opłaty: wtedy zapytam o zgodę).
- Mapa ładuje do 500 miejscówek naraz (bez klastrowania); przy większej liczbie dodam stronicowanie po widocznym obszarze.
- Panel admina (przegląd) pokazuje bieżący rozmiar bazy (`pg_database_size`) i plików (suma rozmiarów w Storage) względem
  limitów 500 MB / 1 GB, z ostrzeżeniem od 80%. To szacunek z bazy; oficjalne zużycie (także transfer) jest w panelu Supabase: **Usage**.
- Service worker (Etap 8) trzyma w cache przeglądarki tylko pliki statyczne aplikacji — powtórne wizyty pobierają mniej z Vercel; nie zapisuje zdjęć ze Storage ani HTML.
- GitHub Actions: repozytorium publiczne → minuty bezpłatne. Gdyby repo stało się prywatne, GitHub Free daje 2000 min/mies.; bez podpiętej karty płatniczej po wyczerpaniu workflow po prostu się zatrzymuje (bez opłat).
- **Miniatury zdjęć** (posty, buildy, miejscówki): przy wysyłce przeglądarka zapisuje obok oryginału drugi plik — 640 px, zwykle 20–60 KB (`<plik>-t.webp|jpg`, kolumna `thumb_path`). Karty buildów i miejscówek, miniatury na stronie głównej i siatki zdjęć w postach pobierają miniaturę (posty przez `srcset`, przeglądarka wybiera rozmiar). Oszczędza to transfer (egress 5 GB/mies.) kosztem ok. 10–20% więcej miejsca w Storage. Bez płatnych transformacji obrazów Supabase i bez optymalizacji obrazów Vercel. Zdjęcia sprzed tej zmiany nie mają miniatur i są pokazywane w pełnym rozmiarze (wystarczy dodać zdjęcie ponownie).
- Limity plików z miniaturami: post 9 plików (4 zdjęcia + 4 miniatury + film), build i miejscówka 12, maks. 60 plików na dobę na użytkownika w każdym buckecie.
- Usuwanie treści przez moderację kasuje też ich pliki (posty, buildy, miejscówki, awatar przy czyszczeniu profilu), więc nie zostają osierocone pliki.

## Kiedy ostrzegę

- Storage > 700 MB, baza > 350 MB lub egress > 3,5 GB w miesiącu (≈70% limitu): informacja i propozycje oszczędności.
- Każda funkcja związana z zarabianiem (Premium, afiliacje, reklamy): informacja o konieczności planu płatnego (Vercel) przed włączeniem.

## Tryb awaryjny (gdy Supabase wstrzyma projekt albo nie odpowiada)

- `apps/web/src/proxy.ts` raz na minutę (w trakcie awarii co 20 s) pyta bazę o jedno id. Odpowiedź 402, 5xx albo dwa razy brak odpowiedzi włącza tryb awaryjny, a powrót bazy go wyłącza. Nic nie trzeba przełączać ręcznie.
- Działają: poradniki i baza części (z zapisanej kopii, bez zdjęć), kalkulatory, ściąga, checklista, quiz, instalacja, rangi. Reszta pokazuje „Przerwa techniczna” (HTTP 503 dla wyszukiwarek).
- Ciasteczka sesji zostają nietknięte, więc po przerwie nikt nie musi się logować od nowa.
- Kopia: `apps/web/src/data/snapshot.json` (tylko treści publiczne, bez autorów i opinii). Odświeżenie: `bash scripts/with-supabase-env.sh node scripts/snapshot.mjs`.
- Datę powrotu po limicie ustawia `QUOTA_RESET` w `apps/web/src/modules/backup/notice.tsx`; po tej dacie komunikat jej nie podaje.
