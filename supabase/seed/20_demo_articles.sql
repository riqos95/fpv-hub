-- =============================================================================
-- Baza wiedzy: poradniki startowe redakcji FPV HUB (is_demo = true, bez autora).
-- Pełne treści przygotowane z pomocą AI na podstawie ogólnodostępnej wiedzy i dokumentacji;
-- artykuł o przepisach sprawdzony z oficjalnymi źródłami (ULC, PAŻP, EASA) w grudniu 2026.
-- Bez danych technicznych konkretnych produktów. Artykuły pokazują adnotację o redakcji.
--
-- Skrypt jest idempotentny (stałe UUID). Istniejący artykuł jest aktualizowany WYŁĄCZNIE wtedy,
-- gdy wciąż jest nietkniętym szkieletem z pierwszej wersji (treść zawiera adnotację
-- „Szkielet artykułu”) — zmiany wprowadzone przez redakcję w panelu nie są nadpisywane.
-- Usunięcie: delete from public.articles where is_demo;
-- =============================================================================

with c as (select slug, id from public.article_categories)
insert into public.articles (id, slug, category_id, title, excerpt, body, level, is_demo, author_id, published_at)
select v.id::uuid, v.slug, c.id, v.title, v.excerpt, btrim(v.body, E'\n'), v.level, true, null, now()
from (values
  ('a6000000-0000-4000-8000-000000000001', 'czym-jest-fpv', 'basics', 'Czym jest FPV? Przewodnik dla początkujących', 'Czym FPV różni się od zwykłego drona, co wchodzi w skład zestawu, dlaczego warto zacząć od symulatora i jak wybrać między gotowym dronem a własną budową.', 'beginner', $md$
FPV (*First Person View*, „widok z pierwszej osoby”) to latanie dronem z obrazem z kamery pokładowej oglądanym na żywo w goglach. Masz wrażenie, że siedzisz w kokpicie — i właśnie to sprawia, że FPV wciąga tak bardzo.

## Czym FPV różni się od „zwykłego” drona

Popularne drony do zdjęć (z GPS i stabilizacją) same utrzymują pozycję: puszczasz drążki i dron wisi w miejscu. Dron FPV zwykle lata w trybie **acro** (ręcznym): nic nie trzyma go w powietrzu za Ciebie. Daje to pełną swobodę — pętle, przeloty przez szczeliny, pościgi za samochodem — ale wymaga nauki.

- **Dron z GPS**: łatwy start, nastawiony na zdjęcia i filmy z powietrza.
- **Dron FPV**: dynamiczny lot, wyścigi, freestyle, filmy „w akcji”; łatwo go rozbić i równie łatwo naprawić.

## Co wchodzi w skład zestawu

1. **Dron** — rama, 4 silniki, regulatory (ESC), kontroler lotu (FC), odbiornik, nadajnik wideo (VTX) i kamera.
2. **Aparatura (nadajnik RC)** — drążki, którymi sterujesz. Dziś najczęściej z łączem ExpressLRS.
3. **Gogle** — analogowe albo cyfrowe (DJI, Walksnail, HDZero). Muszą pasować do systemu wideo w dronie.
4. **Baterie LiPo i ładowarka** — kilka pakietów, bo jeden lot trwa zwykle kilka minut.
5. **Drobne narzędzia** — śrubokręty, zapasowe śmigła, opaski, taśma.

## Zacznij od symulatora

To najlepsza (i najtańsza) rada dla początkujących. W symulatorze FPV podłączasz swoją aparaturę do komputera i uczysz się latać bez ryzyka. Kilkanaście–kilkadziesiąt godzin w symulatorze oszczędza wiele połamanych śmigieł i ram.

- Ćwicz najpierw spokojne zawisy i łagodne zakręty.
- Potem ósemki wokół przeszkód i lot na niskiej wysokości.
- Dopiero później triki (zobacz *Freestyle: pierwsze triki*).

## Gotowy dron czy własna budowa?

- **Gotowy dron (BNF/RTF)** — szybki start, mniej rzeczy do konfiguracji. Dobry na początek, zwłaszcza mały „whoop” do latania w domu i ogrodzie.
- **Własna budowa** — lepiej poznajesz sprzęt, łatwiej naprawiasz, możesz dobrać części. Wymaga lutowania i konfiguracji (zobacz *Budowa pierwszego drona*).

Wiele osób zaczyna od małego gotowego drona i symulatora, a do budowy przechodzi po kilku tygodniach.

## Bezpieczeństwo i przepisy

FPV to lotnictwo — nawet mały dron może zrobić krzywdę. Przed pierwszym lotem na zewnątrz przeczytaj artykuły *Bezpieczeństwo: lista kontrolna przed lotem* i *Przepisy: od czego zacząć*. W goglach nie widzisz otoczenia drona, dlatego przepisy UE wymagają **obserwatora** obok pilota. W Polsce do 31.12.2027 obowiązuje zwolnienie Prezesa ULC, które pozwala latać FPV bez obserwatora w określonych granicach (m.in. do 50 m wysokości) — szczegóły w artykule *Przepisy: od czego zacząć*.

## Słowniczek na start

- **Acro** — tryb ręczny: drążek ustawia prędkość obrotu, a nie kąt przechylenia.
- **Angle/Horizon** — tryby z samopoziomowaniem; przydatne na początek, ale w FPV szybko się z nich wyrasta.
- **Uzbrojenie (arm)** — włączenie silników przełącznikiem na aparaturze.
- **Failsafe** — co robi dron, gdy straci sygnał sterowania (zwykle wyłącza silniki).
- **VTX** — nadajnik wideo w dronie. **VRX** — odbiornik wideo w goglach.
- **Kwad / quad** — potoczna nazwa drona z czterema silnikami.
$md$),
  ('a6000000-0000-4000-8000-000000000002', 'betaflight-pierwsza-konfiguracja', 'betaflight', 'Betaflight: pierwsza konfiguracja', 'Krok po kroku: orientacja płytki, porty, odbiornik, silniki, tryby, test failsafe i OSD. Wszystko bez śmigieł.', 'intermediate', $md$
> Nazwy zakładek i opcji zależą od wersji Betaflight. Przy wątpliwościach sprawdź oficjalną dokumentację Betaflight dla swojej wersji.

Betaflight to najpopularniejsze oprogramowanie kontrolerów lotu w dronach FPV. Konfigurujesz je w programie **Betaflight Configurator** (lub w wersji przeglądarkowej) po podłączeniu drona kablem USB.

## Zanim zaczniesz

- **Zdejmij śmigła.** Zawsze, gdy dron jest podłączony do komputera i baterii.
- Zrób kopię obecnych ustawień: w zakładce **CLI** wpisz `diff all` i zapisz wynik do pliku. Po aktualizacji lub błędzie łatwo do nich wrócisz.
- Jeśli kontroler nie łączy się z komputerem, sprawdź kabel (część kabli USB służy tylko do ładowania) i sterowniki.

## 1. Orientacja płytki i kalibracja

W zakładce startowej (**Setup**) poruszaj dronem — model 3D powinien poruszać się tak samo. Jeśli obraca się inaczej, ustaw orientację płytki w konfiguracji. Na równej powierzchni wykonaj kalibrację akcelerometru (potrzebna m.in. do trybów z samopoziomowaniem).

## 2. Porty (Ports)

Tu przypisujesz urządzenia do portów szeregowych (UART):

- **Odbiornik szeregowy** (np. ExpressLRS/CRSF) — włącz *Serial RX* na porcie, do którego jest przylutowany.
- **VTX** — sterowanie nadajnikiem wideo (np. SmartAudio, Tramp lub MSP dla systemów cyfrowych).
- **GPS** — jeśli go masz.

Nie wyłączaj portu USB (MSP), bo stracisz połączenie z Configuratorem.

## 3. Odbiornik (Receiver)

1. W konfiguracji wybierz tryb odbiornika **Serial** i protokół zgodny z odbiornikiem (dla ExpressLRS: **CRSF**).
2. W zakładce **Receiver** poruszaj drążkami: paski powinny reagować na właściwe osie (roll, pitch, yaw, throttle). Jeśli osie są zamienione, popraw mapowanie kanałów.
3. Zakres drążków powinien wynosić mniej więcej od 1000 do 2000, ze środkiem około 1500.

## 4. Silniki (Motors)

Wciąż **bez śmigieł**:

1. Wybierz protokół ESC (zwykle DShot) zgodny z regulatorami.
2. Włącz test silników i krótko zakręć każdym po kolei. Sprawdź, czy kolejność i kierunek obrotów odpowiadają schematowi w Configuratorze.
3. Jeśli kierunek jest zły, zmień go w ustawieniach ESC albo w narzędziu do kierunku silników (zależnie od wersji), a w Betaflight zaznacz *motor direction is reversed*, jeśli latasz w układzie „props out”.

## 5. Tryby (Modes)

Przypisz funkcje do przełączników na aparaturze:

- **ARM** — uzbrajanie silników. To podstawa; najlepiej przełącznik dwupozycyjny w łatwo dostępnym miejscu.
- **ANGLE** lub **HORIZON** — samopoziomowanie (opcjonalnie, na początek). Bez nich dron lata w trybie acro.
- **BEEPER** — brzęczyk pomocny przy szukaniu drona w trawie.
- **FLIP OVER AFTER CRASH** (tzw. turtle) — odwracanie drona po upadku na plecy (opcjonalnie).

## 6. Failsafe — przetestuj na ziemi

Failsafe decyduje, co się stanie po utracie sygnału. Dla większości lotów najbezpieczniejsze jest wyłączenie silników (*Drop*). Opcja GPS Rescue wymaga GPS i starannej konfiguracji.

**Test (bez śmigieł):** uzbrój drona, podnieś lekko gaz, wyłącz aparaturę. Silniki powinny się zatrzymać w ciągu ok. sekundy. Włącz aparaturę ponownie — dron nie może sam ruszyć bez ponownego uzbrojenia.

## 7. OSD

W zakładce **OSD** ułóż na ekranie gogli najważniejsze informacje: napięcie baterii, czas lotu, siłę sygnału (LQ/RSSI), ostrzeżenia. Napięcie baterii to Twój najważniejszy wskaźnik w powietrzu.

## Najczęstsze błędy

- Brak reakcji odbiornika → zły port UART lub protokół, albo odbiornik niezwiązany z nadajnikiem (zobacz *ExpressLRS: wiązanie odbiornika*).
- Dron nie chce się uzbroić → zobacz *Dron się nie uzbraja: diagnostyka*.
- Dron „wywraca się” zaraz po starcie → zła kolejność lub kierunek silników, albo śmigła założone odwrotnie.

Po zakończeniu zrób ponownie `diff all` i zapisz plik — to kopia Twojej działającej konfiguracji.
$md$),
  ('a6000000-0000-4000-8000-000000000003', 'expresslrs-wiazanie', 'expresslrs', 'ExpressLRS: wiązanie odbiornika', 'Fraza wiązania czy tryb bind, zgodność wersji, ustawienia w Betaflight, test failsafe i najczęstsze problemy z połączeniem.', 'beginner', $md$
> Procedura zależy od wersji firmware ExpressLRS. Przy wątpliwościach korzystaj z oficjalnej dokumentacji ExpressLRS.

ExpressLRS (ELRS) to otwarte łącze sterowania: szybkie, o dużym zasięgu i obecnie bardzo popularne. Żeby aparatura sterowała dronem, nadajnik (moduł w aparaturze) i odbiornik w dronie muszą zostać **związane** (*bind*).

## 1. Zgodność wersji

Nadajnik i odbiornik powinny mieć tę samą **główną wersję** firmware (np. obie 3.x). Różne główne wersje zwykle nie połączą się ze sobą. Wersję sprawdzisz:

- w nadajniku — w skrypcie ExpressLRS (Lua) na aparaturze,
- w odbiorniku — po połączeniu z jego Wi-Fi (o tym niżej) lub w ExpressLRS Configurator.

## 2. Dwa sposoby wiązania

**A. Fraza wiązania (*binding phrase*) — zalecane.** Ten sam tekst ustawiony w nadajniku i odbiorniku sprawia, że łączą się automatycznie po każdym włączeniu. Frazę ustawisz przy wgrywaniu firmware w ExpressLRS Configurator albo przez stronę WWW urządzenia (tryb Wi-Fi). Używaj własnej, unikalnej frazy.

**B. Tryb wiązania (bind).** Bez frazy odbiornik wprowadzasz w tryb wiązania, a w nadajniku wybierasz *Bind* w skrypcie Lua. W wielu wersjach odbiornik wchodzi w tryb wiązania po kilkukrotnym szybkim włączeniu i wyłączeniu zasilania — szczegóły sprawdź w dokumentacji swojej wersji.

## 3. Tryb Wi-Fi odbiornika

Jeśli odbiornik nie połączy się z nadajnikiem przez pewien czas po włączeniu, w wielu wersjach uruchamia własną sieć Wi-Fi. Po połączeniu się z nią telefonem lub komputerem możesz otworzyć stronę konfiguracyjną, sprawdzić wersję, ustawić frazę lub zaktualizować firmware.

## 4. Ustawienia w Betaflight

Odbiornik musi być też poprawnie ustawiony w kontrolerze lotu:

1. Zakładka **Ports**: *Serial RX* na porcie, do którego przylutowano odbiornik (TX odbiornika do RX portu i odwrotnie).
2. Konfiguracja odbiornika: tryb **Serial**, protokół **CRSF**.
3. Zakładka **Receiver**: drążki powinny poruszać właściwe paski.

## 5. Sprawdzenie łącza i failsafe — na ziemi

- Na ekranie gogli (OSD) dodaj wskaźnik jakości łącza (**LQ**) i siły sygnału (**RSSI dBm**). Spadki LQ w locie to sygnał, żeby zawrócić.
- **Przetestuj failsafe bez śmigieł**: uzbrój drona i wyłącz aparaturę — silniki muszą się zatrzymać (zobacz *Betaflight: pierwsza konfiguracja*).
- Ustawienia częstotliwości pakietów (*packet rate*) i mocy nadajnika wpływają na zasięg i opóźnienie. Na początek zostaw wartości domyślne.

## Objawy i możliwe przyczyny

- **Dioda odbiornika miga powoli / szybko, brak połączenia** → inna fraza wiązania, inna główna wersja firmware albo inny region częstotliwości (np. 868/915 MHz vs 2,4 GHz).
- **Połączone, ale drążki nie działają w Betaflight** → zły port UART, zamienione przewody TX/RX albo zły protokół.
- **Zasięg wyraźnie za mały** → uszkodzona lub źle ułożona antena, zbyt niska moc nadajnika, antena zasłonięta przez węglową ramę.
$md$),
  ('a6000000-0000-4000-8000-000000000004', 'analog-wideo-podstawy', 'analog', 'Wideo analogowe: podstawy', 'Jak działa analogowe FPV: kanały i Raceband, moc nadajnika, anteny i polaryzacja oraz typowe problemy z obrazem.', 'beginner', $md$
> Dopuszczalne kanały i moce nadajników wideo zależą od przepisów w Twoim kraju. W Polsce sprawdzaj aktualne regulacje UKE.

Wideo analogowe to najstarszy i wciąż popularny system FPV: tani, prosty i z bardzo małym opóźnieniem. Obraz jest gorszej jakości niż w systemach cyfrowych, ale przy słabym sygnale „śnieży” stopniowo, zamiast nagle się zrywać — wielu pilotów to ceni.

## Jak to działa

1. **Kamera** w dronie przesyła obraz do **nadajnika wideo (VTX)**.
2. VTX nadaje go przez **antenę** w paśmie 5,8 GHz.
3. **Odbiornik (VRX)** w goglach odbiera sygnał na tym samym kanale i wyświetla obraz.

## Pasma i kanały

Pasmo 5,8 GHz jest podzielone na grupy kanałów (np. A, B, E, F, R — *Raceband*). Gogle i VTX muszą być ustawione na **ten sam kanał**.

- Latając w grupie, każdy pilot potrzebuje innego kanału, możliwie odległego od pozostałych. Do tego służy Raceband: jego kanały są rozstawione równomiernie.
- **Zanim włączysz drona przy innych pilotach, zapytaj, jakie kanały są zajęte.** Włączenie VTX na cudzym kanale może zerwać komuś obraz w trakcie lotu.
- Wiele VTX ma tryb *pit mode* (minimalna moc) — przydatny przy zmianie kanału na lotnisku modelarskim.

## Moc nadajnika

Większa moc to większy zasięg, ale też więcej zakłóceń dla innych i więcej ciepła w VTX.

- W UE dla urządzeń bez licencji w tym paśmie często podaje się limit **25 mW EIRP** — sprawdź aktualne przepisy, zanim ustawisz wyższą moc. Wyższe moce mogą wymagać np. uprawnień krótkofalarskich.
- Przelicznik mW ↔ dBm znajdziesz w **Tech Labie** (kalkulator *Moc VTX*) — pamiętaj, że to szacunek.
- **Nigdy nie włączaj VTX bez anteny.** Może to uszkodzić nadajnik.

## Anteny i polaryzacja

- Większość anten FPV ma polaryzację kołową: prawoskrętną (**RHCP**) albo lewoskrętną (**LHCP**). Antena w dronie i w goglach **muszą mieć tę samą polaryzację** — inaczej zasięg spada drastycznie.
- **Anteny dookólne** (np. typu „grzybek”) dobrze sprawdzają się wokół pilota. **Kierunkowe** (patch) dają większy zasięg w jednym kierunku.
- Wiele gogli ma dwa odbiorniki (*diversity*): jedna antena dookólna i jedna kierunkowa to popularny zestaw.
- Ułóż antenę drona tak, by nie zasłaniała jej rama i nie dotykała śmigieł.

## Typowe problemy z obrazem

- **Linie i zakłócenia przy dodaniu gazu** → zakłócenia z zasilania; pomaga kondensator na zasilaniu ESC i porządne prowadzenie przewodów.
- **Obraz znika za drzewem lub budynkiem** → przeszkody blokują 5,8 GHz; latając dalej, trzymaj widoczność anten.
- **Słaby obraz od samego startu** → zła polaryzacja, uszkodzona antena lub inny kanał.
$md$),
  ('a6000000-0000-4000-8000-000000000005', 'dji-system-cyfrowy', 'dji', 'DJI: cyfrowy system wideo', 'Z czego składa się system DJI, jego zalety i wady, połączenie z Betaflight (OSD przez MSP) i dobre praktyki.', 'beginner', $md$
> Opis ogólny, bez danych technicznych konkretnych modeli. Funkcje i zgodność zależą od wersji sprzętu i oprogramowania — sprawdzaj dokumentację producenta.

System cyfrowy DJI przesyła obraz w wysokiej rozdzielczości z małym opóźnieniem. To jeden z najpopularniejszych wyborów dla osób, którym zależy na wyraźnym obrazie w goglach.

## Z czego składa się system

- **Jednostka powietrzna** (*air unit*) w dronie — kamera i nadajnik cyfrowy.
- **Gogle DJI** zgodne z tą jednostką.
- Zwykle **aplikacja i konto DJI** do aktywacji i aktualizacji oprogramowania.

**Zgodność ma kluczowe znaczenie**: nie każde gogle DJI współpracują z każdą jednostką powietrzną. Przed zakupem sprawdź listę zgodności u producenta.

## Zalety i wady

- **+** Wyraźny, szczegółowy obraz; łatwiej omijać gałęzie i oceniać odległość.
- **+** Nagrywanie obrazu w dronie i/lub w goglach.
- **−** Wyższa cena niż analog i zamknięty ekosystem jednego producenta.
- **−** Przy bardzo słabym sygnale obraz może się zacinać lub zrywać, zamiast stopniowo „śnieżyć” jak w analogu.

## Konfiguracja z Betaflight

1. Jednostkę powietrzną podłącza się do wolnego portu UART kontrolera lotu.
2. W zakładce **Ports** włącz na nim komunikację **MSP** (dzięki temu gogle wyświetlają OSD z Betaflight).
3. Ustaw OSD na tryb zgodny z systemem cyfrowym (np. *MSP DisplayPort* / HD) — dokładne opcje zależą od wersji.

## Dobre praktyki

- Aktualizuj oprogramowanie gogli i jednostki powietrznej **parami** — niezgodne wersje to częsty powód braku obrazu.
- Jednostki cyfrowe mocno się grzeją. Nie zostawiaj drona długo włączonego na stole bez przepływu powietrza.
- Anteny trzymaj z dala od śmigieł i węglowej ramy.
- Moc nadawania i pasmo ustawiaj zgodnie z przepisami obowiązującymi w Twoim kraju.
$md$),
  ('a6000000-0000-4000-8000-000000000006', 'walksnail-system-cyfrowy', 'walksnail', 'Walksnail: cyfrowy system wideo', 'Jak działa Walksnail, zalety i wady, konfiguracja OSD w Betaflight oraz wskazówki dotyczące aktualizacji i latania w grupie.', 'beginner', $md$
> Opis ogólny, bez danych technicznych konkretnych modeli. Funkcje i zgodność zależą od wersji sprzętu i oprogramowania — sprawdzaj dokumentację producenta.

Walksnail (Avatar) to cyfrowy system wideo FPV — alternatywa dla DJI z podobnym podejściem: obraz w wysokiej rozdzielczości, małe opóźnienie, własne gogle i jednostki powietrzne.

## Z czego składa się system

- **Jednostka powietrzna** z kamerą w dronie (różne rozmiary, także do małych dronów).
- **Gogle Walksnail** albo zgodny odbiornik (*VRX*) podłączany do innych gogli — sprawdź zgodność przed zakupem.

## Zalety i wady

- **+** Wyraźny obraz i nagrywanie w dronie.
- **+** Szeroki wybór jednostek powietrznych, także lekkich, do małych dronów.
- **−** Wyższa cena niż analog; zamknięty ekosystem.
- **−** Przy słabym sygnale obraz może się zacinać, zamiast stopniowo „śnieżyć”.

## Konfiguracja z Betaflight

1. Podłącz jednostkę powietrzną do wolnego portu UART kontrolera lotu.
2. W zakładce **Ports** włącz **MSP** na tym porcie (OSD z Betaflight w goglach).
3. Wybierz tryb OSD zgodny z systemem cyfrowym (np. *MSP DisplayPort* / HD) — zależnie od wersji Betaflight.

## Dobre praktyki

- Aktualizuj oprogramowanie gogli i jednostek tak, by wersje do siebie pasowały — opis zgodności znajdziesz w informacjach producenta o danej wersji.
- Pilnuj temperatury jednostki powietrznej na ziemi.
- Ustaw moc nadawania zgodnie z przepisami w Twoim kraju.
- Latając w grupie z innymi systemami (analog, DJI, HDZero), uzgodnijcie kanały — systemy cyfrowe też korzystają z pasma 5,8 GHz.
$md$),
  ('a6000000-0000-4000-8000-000000000007', 'hdzero-system-cyfrowy', 'hdzero', 'HDZero: cyfrowy system wideo', 'Cyfrowe FPV ze stałym, małym opóźnieniem: czym się wyróżnia HDZero, zalety i wady oraz konfiguracja z Betaflight.', 'intermediate', $md$
> Opis ogólny, bez danych technicznych konkretnych modeli. Funkcje i zgodność zależą od wersji sprzętu i oprogramowania — sprawdzaj dokumentację producenta.

HDZero to cyfrowy system wideo zaprojektowany z myślą o **stałym, bardzo małym opóźnieniu**. Dlatego chętnie wybierają go piloci wyścigowi i ci, którzy latają blisko przeszkód.

## Czym się wyróżnia

- **Przewidywalne opóźnienie** — obraz nie „przyspiesza i zwalnia” zależnie od sygnału.
- **Zachowanie przy słabym sygnale** podobne do analogu: obraz stopniowo się pogarsza, zamiast nagle się zrywać.
- **Kanały jak w analogu** — łatwo dzielić pasmo z innymi pilotami na zawodach.

## Z czego składa się system

- **Nadajnik (VTX) i kamera HDZero** w dronie.
- **Gogle HDZero** albo zgodny odbiornik do innych gogli.

## Zalety i wady

- **+** Bardzo małe, stałe opóźnienie; dobre do wyścigów i latania w grupie.
- **+** Otwarte podejście do OSD i dobra współpraca z Betaflight.
- **−** Obraz zwykle mniej szczegółowy niż w DJI czy Walksnail przy dobrym sygnale.
- **−** Wymaga dedykowanych gogli lub odbiornika.

## Konfiguracja z Betaflight

1. VTX podłącz do wolnego portu UART kontrolera lotu.
2. W zakładce **Ports** włącz **MSP** na tym porcie.
3. Ustaw tryb OSD zgodny z systemem cyfrowym (np. *MSP DisplayPort*), zależnie od wersji Betaflight.
4. Kanał i moc ustawisz w menu VTX lub z poziomu Betaflight.

## Dobre praktyki

- Aktualizuj oprogramowanie VTX i gogli do zgodnych wersji.
- Na zawodach ustal kanały z organizatorem i włączaj drona dopiero, gdy możesz nadawać.
- Pilnuj chłodzenia VTX na ziemi.
- Moc ustawiaj zgodnie z przepisami w Twoim kraju.
$md$),
  ('a6000000-0000-4000-8000-000000000008', 'lipo-bezpieczne-ladowanie', 'lipo', 'LiPo: ładowanie i przechowywanie', 'Napięcia ogniw, bezpieczne ładowanie z balanserem, napięcie storage, kiedy wycofać pakiet, zima i utylizacja.', 'beginner', $md$
> Zawsze stosuj się do instrukcji producenta baterii i ładowarki. Poniższe wartości to typowe zasady dla akumulatorów LiPo, a nie dane konkretnych modeli.

Akumulatory litowo-polimerowe (LiPo) dają dronom FPV ogromną moc przy małej masie. Ta sama cecha sprawia, że źle traktowane mogą się zapalić. Kilka prostych nawyków wystarczy, żeby latać bezpiecznie.

## Podstawy: ogniwa i napięcia

Pakiet składa się z ogniw połączonych szeregowo — oznaczenie **4S** to 4 ogniwa, **6S** to 6 ogniw. Typowe napięcia jednego ogniwa LiPo:

- **4,20 V** — w pełni naładowane (dla ogniw HV, oznaczonych LiHV, producent podaje wyższe napięcie — zwykle 4,35 V).
- **ok. 3,7 V** — napięcie nominalne.
- **ok. 3,8 V** — napięcie do przechowywania (*storage*).
- **ok. 3,5 V w spoczynku** — rozsądna granica, przy której warto kończyć lot. Pod obciążeniem napięcie chwilowo spada niżej; nie dopuszczaj do głębokiego rozładowania.

Ustaw w OSD wyświetlanie napięcia (najlepiej średniego na ogniwo) i ostrzeżenie o niskim napięciu.

## Ładowanie

1. Używaj ładowarki z **balanserem** i zawsze podłączaj złącze balansera.
2. Wybierz właściwy typ ogniw (LiPo / LiHV) i liczbę ogniw.
3. Prąd ładowania: bezpieczna wartość domyślna to **1C** (np. 1,3 A dla pakietu 1300 mAh). Wyższy prąd tylko wtedy, gdy dopuszcza go producent.
4. **Nie zostawiaj ładowania bez nadzoru.** Ładuj na niepalnym podłożu, najlepiej w worku lub skrzynce ognioodpornej.
5. Nie ładuj pakietu gorącego tuż po locie — poczekaj, aż ostygnie.

## Przechowywanie

- Jeśli nie latasz przez kilka dni, ustaw pakiety na napięcie **storage** (funkcja w ładowarce).
- Trzymaj je w chłodnym, suchym miejscu, w pojemniku ognioodpornym.
- Nie przechowuj w pełni naładowanych pakietów przez dłuższy czas i nie zostawiaj ich w nagrzanym samochodzie.

## Kiedy pakiet wycofać

- **Spuchnięty** pakiet („poduszka”) — przestań używać.
- Uszkodzona folia, wgniecenia po kraksie, przecięte przewody.
- Ogniwo, które wyraźnie odbiega napięciem od pozostałych i nie wyrównuje się po balansowaniu.

## Zimą

Zimne ogniwa oddają mniej mocy i szybciej „siadają” pod obciążeniem. Trzymaj pakiety w cieple do momentu startu i licz się z krótszymi lotami. Czas lotu oszacujesz w **Tech Labie** (kalkulator *Czas lotu* — to szacunek, nie gwarancja).

## Utylizacja

Zużytych akumulatorów nie wyrzucaj do śmieci. Rozładuj pakiet zgodnie z instrukcją ładowarki (funkcja rozładowania) i oddaj go do punktu zbiórki zużytych baterii (np. w sklepie z elektroniką lub PSZOK).

## Gdy pakiet się zapali

Nie gaś wodą płonącego pakietu podłączonego do zasilania. Odsuń się, odetnij zasilanie ładowarki, jeśli to bezpieczne, i wezwij pomoc. Właśnie dlatego ładuje się w miejscu, gdzie ogień nie ma się czym rozprzestrzenić.
$md$),
  ('a6000000-0000-4000-8000-000000000009', 'long-range-planowanie', 'long-range', 'Long range: planowanie lotu', 'Granice zgodne z przepisami, łącze sterowania i wideo, zapas baterii, failsafe i GPS Rescue oraz lista do planowania lotu.', 'advanced', $md$
> **Ważne:** w kategorii otwartej (UE) dron musi pozostawać w zasięgu wzroku — w FPV pilnuje go obserwator stojący obok pilota. W Polsce do 31.12.2027 zwolnienie Prezesa ULC pozwala latać FPV bez obserwatora, ale tylko do 50 m wysokości i do 200 m (A1/A2) lub 500 m (A3) od pilota. Loty dalej, poza zasięgiem wzroku (BVLOS), wymagają innej kategorii i zezwoleń. Zobacz *Przepisy: od czego zacząć*.

„Long range” w FPV to loty na większe odległości i dłuższe przeloty — nad polami, wzdłuż wybrzeża, w górach. Taki lot wymaga planu: łącze, bateria i zachowanie drona po utracie sygnału muszą być przemyślane, zanim wystartujesz.

## 1. Granice zgodne z przepisami

Planuj trasę tak, by **obserwator przez cały czas widział drona** — a jeśli latasz bez obserwatora na podstawie zwolnienia ULC, tak, by dron nie wznosił się wyżej niż 50 m i nie oddalał dalej niż 200 m (A1/A2) lub 500 m (A3) od ciebie. W praktyce oznacza to loty w otwartym terenie, z dobrą widocznością, bez znikania drona za przeszkodami. Sprawdź też strefy przestrzeni powietrznej i zgłoś lot zgodnie z obowiązującymi zasadami.

## 2. Łącze sterowania i wideo

- **Jakość łącza (LQ) i RSSI** wyświetlaj w OSD. Ustal próg, przy którym zawracasz — i trzymaj się go.
- Najsłabszym ogniwem jest zwykle **wideo**: obraz pogarsza się wcześniej niż łącze sterowania. Gdy obraz się psuje, zawracaj.
- Anteny: odpowiednie ułożenie i polaryzacja, anteny drona z dala od węglowej ramy.
- Teren i przeszkody osłabiają sygnał bardziej niż sama odległość.

## 3. Bateria i zapas

- Zaplanuj **zawrócenie na połowie** dostępnej energii (a w wietrze — wcześniej). Lot pod wiatr z powrotem zjada więcej baterii.
- Obserwuj w OSD napięcie i zużytą pojemność (mAh). Szacunkowy czas lotu znajdziesz w **Tech Labie**.
- Zimą licz się z krótszym czasem lotu.

## 4. Failsafe i GPS Rescue

- **Failsafe** określa, co dron zrobi po utracie sygnału sterowania. Najprostsza opcja to wyłączenie silników (dron spada).
- **GPS Rescue** w Betaflight pozwala dronowi z modułem GPS wrócić w stronę miejsca startu. Wymaga poprawnej konfiguracji, dobrej liczby satelitów przed startem i **testów w bezpiecznych warunkach**. To pomoc awaryjna, a nie autopilot.
- Zawsze przetestuj failsafe na ziemi (bez śmigieł) po każdej zmianie konfiguracji.

## 5. Plan lotu — lista

1. Sprawdź pogodę: wiatr na wysokości bywa dużo silniejszy niż przy ziemi.
2. Sprawdź strefy i zgłoś lot.
3. Jeśli latasz z obserwatorem, ustal z nim trasę i sygnały (np. „wracaj”, „ląduj”).
4. Naładuj baterie, sprawdź anteny i mocowanie GPS.
5. Przed startem poczekaj na wystarczającą liczbę satelitów (jeśli używasz GPS Rescue).
6. Wróć z zapasem — nigdy „na styk”.

## 6. Odnajdywanie drona

Brzęczyk (beeper) uruchamiany po utracie sygnału, ostatnia pozycja GPS w OSD lub nagraniu z gogli oraz osobny lokalizator bardzo ułatwiają szukanie drona po awarii.
$md$),
  ('a6000000-0000-4000-8000-000000000010', 'freestyle-pierwsze-triki', 'freestyle', 'Freestyle: pierwsze triki', 'Ścieżka nauki od płynnych zakrętów i ósemek po flip, roll, power loop, split-S i nurkowanie, z zasadami bezpieczeństwa.', 'intermediate', $md$
> Ucz się nowych trików najpierw w symulatorze, a w terenie — z dala od ludzi, z obserwatorem (albo w granicach zwolnienia ULC) i na wysokości dającej zapas na błąd.

Freestyle to swobodne latanie akrobacyjne: płynne przeloty, pętle i obroty wokół przeszkód. Najważniejsza zasada: **najpierw płynność, potem triki**.

## Zanim zaczniesz

- Lataj w trybie **acro** — bez samopoziomowania. Na początku jest trudniej, ale tylko w acro wykonasz prawdziwe triki.
- Ustaw kamerę pod kątem (np. 20–35°) — przy wyższej prędkości lot jest wtedy bardziej naturalny. Na start wybierz mniejszy kąt.
- Ustaw **rates** (czułość drążków) tak, by dron nie był nerwowy. Wiele osób zaczyna od umiarkowanych wartości i stopniowo je podnosi.

## Ścieżka nauki

1. **Kontrola gazu** — utrzymanie stałej wysokości w szybkim przelocie i zakrętach.
2. **Płynne zakręty** — skręcaj połączeniem roll i yaw, jak samolot, a nie samym yaw.
3. **Ósemki wokół dwóch przeszkód** — na stałej wysokości, potem coraz niżej i ciaśniej.
4. **Flip i roll** — szybki obrót wokół osi pitch (flip) lub roll (roll) na wysokości. Pamiętaj o dodaniu gazu po obrocie, żeby wyhamować opadanie.
5. **Power loop** — pętla w pionie nad przeszkodą: rozpędzasz się, ciągniesz drążek pitch i prowadzisz drona nad przeszkodą z powrotem.
6. **Split-S** — półobrót i zanurkowanie w dół, np. z drzewa lub budynku, z wyjściem w przeciwnym kierunku.
7. **Dive (nurkowanie)** — opadanie wzdłuż obiektu z kontrolą prędkości gazem.

## Jak ćwiczyć

- Każdy nowy trik: **symulator → wysoko w terenie → niżej i bliżej przeszkód**.
- Nagrywaj loty i oglądaj je po sesji. Szybko zobaczysz, gdzie tracisz płynność.
- Krótkie sesje z przerwami są skuteczniejsze niż jedna długa.

## Bezpieczeństwo

- Freestyle tylko z dala od ludzi, zwierząt i cudzej własności.
- Obserwator obok Ciebie — w kategorii otwartej to zasada UE przy lotach w goglach (w Polsce do 31.12.2027 zwolnienie Prezesa ULC pozwala latać bez niego w określonych granicach).
- Ustaw **failsafe** i sprawdź go na ziemi.
- Po kraksie obejrzyj śmigła, ramę i mocowanie baterii, zanim znów wystartujesz.
$md$),
  ('a6000000-0000-4000-8000-000000000011', 'budowa-pierwszego-drona', 'building', 'Budowa pierwszego drona', 'Narzędzia, kolejność montażu, sprawdzenie zwarć i smoke stopper przed pierwszym zasileniem, konfiguracja i pierwszy lot.', 'intermediate', $md$
> Lutowanie i elektronika wiążą się z ryzykiem oparzeń i zwarć. Pracuj w przewietrzanym miejscu i nie podłączaj baterii, dopóki nie sprawdzisz połączeń.

Złożenie pierwszego drona to świetny sposób, żeby zrozumieć sprzęt i łatwo naprawiać go po kraksach. Poniżej typowa kolejność prac dla drona 5" z osobnym kontrolerem lotu i regulatorami (tzw. *stack*). Szczegóły zawsze sprawdzaj w schematach producentów swoich części.

## Narzędzia

- **Lutownica z regulacją temperatury** (z mocą wystarczającą do grubych przewodów zasilających) i kilka grotów.
- Cyna (popularnie 63/37 lub 60/40), topnik.
- **Multimetr** — do sprawdzania zwarć.
- **Smoke stopper** (bezpiecznik do pierwszego podłączenia baterii) lub zasilacz laboratoryjny z ograniczeniem prądu.
- Śrubokręty imbusowe, szczypce, obcinaczki, koszulki termokurczliwe, opaski, taśma dwustronna.

## Kolejność montażu

1. **Rama** — złóż ją i dokręć śruby (warto zabezpieczyć je klejem do gwintów o niskiej sile).
2. **Silniki** — przykręć je tak, by śruby nie dotykały uzwojeń (za długie śruby to częsta przyczyna zwarć).
3. **Regulator (ESC)** — przylutuj przewody silników. Kolejność przewodów silnika zmienia tylko kierunek obrotów, który i tak ustawisz później w oprogramowaniu.
4. **Przewód zasilający i kondensator** — przylutuj złącze baterii i kondensator niskoimpedancyjny do padów zasilania ESC (zwróć uwagę na polaryzację!). Kondensator ogranicza skoki napięcia i zakłócenia w obrazie.
5. **Kontroler lotu (FC)** — połącz z ESC przewodem z zestawu, zamontuj na gumowych podkładkach antywibracyjnych.
6. **Odbiornik** — przylutuj do wolnego portu UART (TX↔RX), zasilanie 5 V i masa.
7. **Kamera i VTX** (lub jednostka cyfrowa) — według schematu producenta.
8. **Anteny** — z dala od śmigieł, najlepiej w osłonach.

## Zanim pierwszy raz podłączysz baterię

1. **Multimetrem sprawdź zwarcie** między + i − na złączu baterii. Odczyt bliski zeru (lub sygnał ciągłości) oznacza zwarcie — szukaj przyczyny.
2. Obejrzyj luty: żadnych kulek cyny między padami.
3. Podłącz baterię **przez smoke stopper**. Jeśli zaświeci się mocno lub coś się grzeje — odłącz i szukaj problemu.

## Konfiguracja

Dalej: *Betaflight: pierwsza konfiguracja* oraz *ExpressLRS: wiązanie odbiornika*. Wszystko **bez śmigieł**.

## Pierwszy lot

- Załóż śmigła zgodnie z kierunkiem obrotu silników (schemat w Betaflight).
- Sprawdź failsafe i uzbrajanie na ziemi.
- Pierwszy start: krótki zawis na niskiej wysokości w otwartym terenie, z obserwatorem.
- Po locie sprawdź temperaturę silników — wyraźnie gorące silniki to sygnał problemu z konfiguracją lub mechaniką.

Wagę drona i szacunkowy koszt części policzysz w **Tech Labie** (kalkulatory *Masa i udziały* oraz *Koszt buildu*).
$md$),
  ('a6000000-0000-4000-8000-000000000012', 'diagnostyka-dron-nie-uzbraja', 'troubleshooting', 'Dron się nie uzbraja: diagnostyka', 'Gdzie znaleźć przyczynę blokady uzbrojenia i co oznaczają najczęstsze flagi Betaflight: THROTTLE, ANGLE, RXLOSS, ARMSWITCH i inne.', 'beginner', $md$
> Nazwy flag zależą od wersji Betaflight. Pełną, aktualną listę znajdziesz w dokumentacji Betaflight.

Dron nie chce się uzbroić? Betaflight zwykle mówi dokładnie dlaczego — trzeba tylko wiedzieć, gdzie patrzeć.

## Gdzie znaleźć przyczynę

- **W goglach (OSD)** — przy próbie uzbrojenia często pojawia się komunikat lub nazwa flagi blokady.
- **W Betaflight Configurator** — w zakładce startowej (*Setup*) widać listę **Arming Disable Flags**.
- **W CLI** — polecenie `status` wypisuje aktywne flagi blokujące uzbrojenie.

## Najczęstsze flagi i co z nimi zrobić

- **THROTTLE** — gaz nie jest w najniższej pozycji. Opuść drążek gazu do końca; sprawdź w zakładce *Receiver*, czy minimum gazu jest poniżej progu.
- **ANGLE** — dron jest za bardzo pochylony. Postaw go na płaskim podłożu; jeśli stoi płasko, skalibruj akcelerometr.
- **RXLOSS / FAILSAFE** — brak sygnału z odbiornika. Sprawdź wiązanie, port UART i protokół (zobacz *ExpressLRS: wiązanie odbiornika*).
- **ARMSWITCH** — przełącznik ARM był włączony podczas podłączania baterii. Wyłącz go i włącz ponownie.
- **MSP** — dron jest podłączony do Configuratora. To normalne przy pracy na biurku; odłącz USB, żeby latać.
- **CLI** — otwarta zakładka CLI. Wyjdź z niej.
- **CALIB** — trwa kalibracja; odczekaj chwilę bez ruszania drona.
- **NOPREARM** — skonfigurowano tryb *PREARM*, ale nie jest włączony.
- **RPMFILTER** — filtr RPM jest włączony, ale regulatory nie przesyłają danych telemetrii (sprawdź ustawienia dwukierunkowego DShot i firmware ESC).

## Inne częste przyczyny

- **Odwrócony kanał lub zła mapa kanałów** — np. gaz na innym drążku. Sprawdź w zakładce *Receiver*.
- **Tryb ARM przypisany do innego przełącznika** niż myślisz — zakładka *Modes* podświetla aktywne tryby.
- **Zbyt niskie napięcie** lub brak zasilania ESC (dron podłączony tylko przez USB).

## Uzbraja się, ale od razu „wariuje”

To osobny problem: zła kolejność lub kierunek silników, śmigła założone odwrotnie albo zła orientacja płytki. **Zdejmij śmigła** i sprawdź wszystko w zakładce *Motors* (zobacz *Betaflight: pierwsza konfiguracja*).
$md$),
  ('a6000000-0000-4000-8000-000000000013', 'bezpieczenstwo-przed-lotem', 'safety', 'Bezpieczeństwo: lista kontrolna przed lotem', 'Lista kontrolna do odhaczenia: przed wyjazdem, przed startem, w trakcie i po locie oraz co zrobić, gdy coś pójdzie nie tak.', 'beginner', $md$
Kilka minut kontroli przed lotem zapobiega większości wypadków. Wydrukuj tę listę albo miej ją w telefonie.

## Przed wyjazdem

- [ ] Baterie naładowane (i bateria aparatury oraz gogli).
- [ ] Zapasowe śmigła, narzędzia, opaski, taśma.
- [ ] Sprawdzona pogoda: wiatr, opady, temperatura.
- [ ] Miejsce lotu: strefy przestrzeni powietrznej, zgoda właściciela terenu, odległość od ludzi i zabudowy.
- [ ] Obserwator, który pojedzie z Tobą — albo plan lotu w granicach zwolnienia ULC (do 50 m wysokości, 200 m/500 m od pilota).

## Na miejscu, przed startem

- [ ] Rozejrzyj się: ludzie, zwierzęta, linie energetyczne, drzewa, drogi.
- [ ] Zgłoś lot zgodnie z obowiązującymi zasadami (zobacz *Przepisy: od czego zacząć*).
- [ ] Sprawdź kanał wideo — czy nie zakłócisz innych pilotów.
- [ ] Śmigła: nieuszkodzone, właściwy kierunek, dobrze dokręcone.
- [ ] Bateria: dobrze zamocowana paskiem, bez uszkodzeń i spuchnięcia.
- [ ] Anteny: całe, z dala od śmigieł.
- [ ] Aparatura: właściwy model wybrany, przełącznik ARM wyłączony.
- [ ] OSD: widać napięcie baterii i jakość łącza.
- [ ] Failsafe sprawdzony po ostatniej zmianie konfiguracji.

## Podczas lotu

- [ ] Obserwator obok Ciebie, ma drona w zasięgu wzroku i może Cię ostrzec — albo lot bez obserwatora w granicach zwolnienia ULC.
- [ ] Nie lataj nad ludźmi ani w ich pobliżu.
- [ ] Obserwuj napięcie i wracaj z zapasem.
- [ ] Przy słabnącym obrazie lub łączu — zawróć od razu.

## Po locie

- [ ] Rozbrój drona, zanim do niego podejdziesz.
- [ ] Odłącz baterię, sprawdź jej temperaturę i stan.
- [ ] Obejrzyj śmigła, ramę i silniki.
- [ ] Ciepłe baterie odstaw do ostygnięcia przed ładowaniem.

## Gdy coś pójdzie nie tak

- Natychmiast rozbrój silniki przełącznikiem ARM.
- Jeśli dron spadł w miejscu publicznym lub w pobliżu ludzi — najpierw sprawdź, czy nikomu nic się nie stało.
- Bateria uszkodzona w kraksie: odłącz, odłóż na niepalne podłoże i obserwuj, czy się nie nagrzewa.
$md$),
  ('a6000000-0000-4000-8000-000000000014', 'przepisy-od-czego-zaczac', 'regulations', 'Przepisy: od czego zacząć', 'Oficjalne źródła, rejestracja operatora, szkolenie, obserwator i zwolnienie ULC dla FPV, strefy i DroneTower, obowiązkowe OC. Stan na grudzień 2026.', 'beginner', $md$
> **Stan na grudzień 2026.** Przepisy dotyczące dronów często się zmieniają. Ten artykuł to przewodnik po tematach i źródłach, a nie porada prawna. Przed lotem zawsze sprawdź aktualne informacje na stronach ULC, PAŻP i EASA.

## Oficjalne źródła

- **Urząd Lotnictwa Cywilnego (ULC)** — [ulc.gov.pl](https://ulc.gov.pl): przepisy, pytania i odpowiedzi, kategorie operacji.
- **Portal dronowy ULC** — [drony.gov.pl](https://drony.gov.pl): rejestracja operatora, szkolenia i egzaminy online.
- **Polska Agencja Żeglugi Powietrznej (PAŻP)** — [pansa.pl](https://www.pansa.pl): strefy w przestrzeni powietrznej i zgłaszanie lotów (aplikacja DroneTower).
- **EASA** — [FAQ o lotach FPV w kategorii otwartej](https://www.easa.europa.eu/en/the-agency/faqs/i-am-drone-racing-andor-flying-drones-goggles-fpv-open-category): wyjaśnienia przepisów unijnych.

## 1. Kategoria otwarta i podkategorie

Większość rekreacyjnych lotów FPV odbywa się w **kategorii otwartej**, podzielonej na podkategorie A1, A2 i A3 — różnią się odległością od ludzi i wymaganiami wobec drona oraz pilota. Szybkie, cięższe drony FPV latają zwykle w **A3**: z dala od ludzi i zabudowy. Szczegóły (masa, klasy dronów, odległości) sprawdź w materiałach ULC.

## 2. Rejestracja operatora

Operatora drona rejestruje się w systemie ULC (drony.gov.pl). Otrzymany **numer operatora** umieszcza się na dronie. Obowiązek rejestracji zależy m.in. od masy drona i tego, czy ma kamerę — w praktyce dotyczy niemal każdego drona FPV, bo każdy ma kamerę.

## 3. Szkolenie i egzamin

Dla kategorii otwartej ULC udostępnia **bezpłatne szkolenie online i test** (A1/A3). Podkategoria A2 wymaga dodatkowego przygotowania. Zasady obowiązkowości dla najlżejszych dronów sprawdź na stronie ULC.

## 4. Wiek

Według informacji urzędowych minimalny wiek samodzielnego pilota drona w Polsce to **14 lat**; młodsze osoby mogą latać pod nadzorem uprawnionej osoby dorosłej. Sprawdź aktualne zasady przed lotem.

## 5. Lot w goglach: obserwator albo zwolnienie ULC

EASA wyjaśnia, że gogle FPV nie zapewniają widoczności drona (VLOS), dlatego według przepisów UE **lot FPV w kategorii otwartej wymaga obserwatora**. Obserwator stoi obok pilota, patrzy na drona i natychmiast ostrzega o zagrożeniach.

**W Polsce obowiązuje czasowe zwolnienie Prezesa ULC** z obowiązku VLOS dla lotów FPV w kategorii otwartej (decyzja z 12.10.2026, ważna od 13.10.2026 do 31.12.2027; wcześniej podobne zwolnienie obowiązywało od 12.02 do 12.10.2026). Pozwala latać w goglach **bez obserwatora**, jeśli:

- dron leci najwyżej **50 m nad ziemią**;
- w **A1** i **A2** jest nie dalej niż **200 m** w poziomie od pilota;
- w **A3** jest nie dalej niż **500 m** od pilota, waży poniżej 4 kg, a lot odbywa się co najmniej 150 m od terenów mieszkalnych, handlowych, przemysłowych i rekreacyjnych;
- spełniasz pozostałe wymagania swojej podkategorii (klasa i masa drona, szkolenie, odległość od ludzi).

Zwolnienie nie znosi warunków stref: jeśli strefa geograficzna wymaga VLOS albo obserwatora, nadal trzeba to spełnić. Warunki mogą się zmienić — przed lotem sprawdź aktualną decyzję na [ulc.gov.pl](https://ulc.gov.pl/drony/odstepstwa-altmoc/fpv). Obserwator wciąż bardzo pomaga, zwłaszcza na początku.

## 6. Strefy i zgłaszanie lotu

- Przestrzeń powietrzna jest podzielona na strefy — część jest zakazana (np. DRA-P), część wymaga zgody zarządzającego (np. DRA-R).
- Przed każdym lotem sprawdź strefy i **zgłoś lot w aplikacji DroneTower** PAŻP zgodnie z jej instrukcją. W niektórych strefach (np. w pobliżu lotnisk) potrzebne są dodatkowe zgody lub plan lotu.
- **Mapa miejscówek w FPV HUB nie mówi, czy lot w danym miejscu jest legalny.** Zawsze sprawdzaj strefy w oficjalnych narzędziach.

## 7. Ubezpieczenie OC

Od **13 listopada 2025** w Polsce obowiązuje **ubezpieczenie OC** dla operatorów dronów o masie od 250 g do 20 kg — także przy lotach rekreacyjnych. Za brak polisy grozi kara pieniężna. Nawet przy lżejszym dronie OC jest dobrym pomysłem.

## 8. Wyścigi i pokazy

Według EASA prywatny wyścig bez widzów może odbyć się w podkategorii A3. Wydarzenia z widzami wymagają zezwolenia (np. w ramach klubu lub stowarzyszenia z odpowiednią zgodą albo w kategorii szczególnej).

## 9. Prywatność i teren

Nagrywasz obraz — szanuj prywatność innych osób. Przed startem uzyskaj zgodę właściciela terenu i sprawdź lokalne zakazy (np. parki narodowe, obiekty chronione).

## Co sprawdzić przed pierwszym lotem

1. Rejestracja operatora i numer na dronie.
2. Szkolenie i test dla swojej podkategorii.
3. Ubezpieczenie OC (dla dronów od 250 g).
4. Obserwator obok ciebie albo lot w granicach zwolnienia ULC dla FPV.
5. Strefy i zgłoszenie lotu w DroneTower.
$md$)
) as v(id, slug, cat, title, excerpt, level, body)
join c on c.slug = v.cat
on conflict (id) do update
  set title = excluded.title,
      excerpt = excluded.excerpt,
      body = excluded.body,
      level = excluded.level,
      updated_at = now()
  where public.articles.is_demo
    and public.articles.edited_at is null
    and public.articles.body ilike '%szkielet artykułu%';
