-- =============================================================================
-- Baza wiedzy: SZKIELETY artykułów (is_demo = true, bez autora). To przykładowe struktury
-- do uzupełnienia przez redakcję (owner/moderator z MFA), a nie zweryfikowane poradniki.
-- Każdy artykuł zaczyna się od wyraźnej adnotacji. Artykuł o przepisach zawiera ostrzeżenie,
-- że obowiązuje aktualne prawo i oficjalne źródła.
-- Skrypt jest idempotentny (stałe UUID, on conflict do nothing).
-- Usunięcie: delete from public.articles where is_demo;
-- =============================================================================

with c as (select slug, id from public.article_categories)
insert into public.articles (id, slug, category_id, title, excerpt, body, level, is_demo, author_id, published_at)
select v.id::uuid, v.slug, c.id, v.title, v.excerpt, btrim(v.body, E'\n'), v.level, true, null, now()
from (values
  ('a6000000-0000-4000-8000-000000000001', 'czym-jest-fpv', 'basics', 'Czym jest FPV? (szkielet)', 'Przykładowa struktura artykułu wprowadzającego: sprzęt, pierwsze kroki, symulator.', 'beginner', $md$
> **Szkielet artykułu (przykład).** Treść do uzupełnienia i weryfikacji przez redakcję.

## O czym jest ten artykuł

FPV (*First Person View*) to latanie z widokiem z kamery drona, oglądanym na żywo w goglach.

## Plan artykułu

1. Czym FPV różni się od zwykłych dronów z GPS
2. Elementy zestawu: dron, aparatura, gogle, baterie, ładowarka
3. **Symulator** jako pierwszy krok
4. Gotowy dron czy własna budowa
5. Bezpieczeństwo i przepisy (zobacz kategorię *Przepisy*)

## Do uzupełnienia

- Słowniczek podstawowych pojęć
- Lista pytań, które warto zadać przed zakupem
$md$),
  ('a6000000-0000-4000-8000-000000000002', 'betaflight-pierwsza-konfiguracja', 'betaflight', 'Betaflight: pierwsza konfiguracja (szkielet)', 'Przykładowa lista kroków konfiguracji kontrolera lotu.', 'intermediate', $md$
> **Szkielet artykułu (przykład).** Kroki i nazwy opcji zależą od wersji oprogramowania. Sprawdź oficjalną dokumentację Betaflight.

## Zanim zaczniesz

- **Zdejmij śmigła** na czas konfiguracji.
- Zrób kopię ustawień poleceniem `diff all` w zakładce CLI.

## Plan artykułu

1. Podłączenie i sterowniki
2. Zakładka *Ports*: odbiornik i peryferia
3. Kierunek silników i orientacja płytki
4. Tryby lotu (*Modes*): uzbrajanie, tryb awaryjny
5. Failsafe: test na ziemi

## Do uzupełnienia

- Zrzuty ekranu (dodawane przez redakcję)
- Najczęstsze błędy
$md$),
  ('a6000000-0000-4000-8000-000000000003', 'expresslrs-wiazanie', 'expresslrs', 'ExpressLRS: wiązanie odbiornika (szkielet)', 'Przykładowa struktura poradnika o łączeniu nadajnika i odbiornika.', 'beginner', $md$
> **Szkielet artykułu (przykład).** Procedura zależy od wersji firmware. Korzystaj z oficjalnej dokumentacji ExpressLRS.

## Plan artykułu

1. Zgodność wersji firmware nadajnika i odbiornika
2. Fraza wiązania (*binding phrase*) a tryb wiązania
3. Ustawienie protokołu odbiornika w kontrolerze lotu
4. Sprawdzenie zasięgu i failsafe **na ziemi**

## Do uzupełnienia

- Tabela objawów i możliwych przyczyn
$md$),
  ('a6000000-0000-4000-8000-000000000004', 'analog-wideo-podstawy', 'analog', 'Wideo analogowe: podstawy (szkielet)', 'Przykładowy zarys: kanały, moc nadajnika, anteny.', 'beginner', $md$
> **Szkielet artykułu (przykład).** Dopuszczalne kanały i moce nadajników zależą od przepisów w Twoim kraju.

## Plan artykułu

1. Kamera, nadajnik (VTX), antena, odbiornik w goglach
2. Pasma i kanały: dlaczego wybór kanału ma znaczenie przy lataniu w grupie
3. Moc nadajnika: szacunki w **Tech Labie** (kalkulator mW ↔ dBm)
4. Polaryzacja anten

## Do uzupełnienia

- Sprawdzone informacje o lokalnych limitach mocy (z oficjalnych źródeł)
$md$),
  ('a6000000-0000-4000-8000-000000000005', 'dji-system-cyfrowy', 'dji', 'DJI: cyfrowy system wideo (szkielet)', 'Przykładowa struktura opisu systemu cyfrowego.', 'beginner', $md$
> **Szkielet artykułu (przykład).** Nie zawiera specyfikacji produktów. Dane techniczne uzupełnij wyłącznie z oficjalnych materiałów producenta.

## Plan artykułu

1. Elementy systemu: jednostka powietrzna, kamera, gogle
2. Aktualizacje firmware i aktywacja
3. Konfiguracja OSD w kontrolerze lotu
4. Porównanie z innymi systemami: zobacz **Tech Lab → systemy wideo**
$md$),
  ('a6000000-0000-4000-8000-000000000006', 'walksnail-system-cyfrowy', 'walksnail', 'Walksnail: cyfrowy system wideo (szkielet)', 'Przykładowa struktura opisu systemu cyfrowego.', 'beginner', $md$
> **Szkielet artykułu (przykład).** Nie zawiera specyfikacji produktów. Dane techniczne uzupełnij wyłącznie z oficjalnych materiałów producenta.

## Plan artykułu

1. Elementy systemu i zgodność
2. Aktualizacje firmware
3. Konfiguracja OSD
4. Typowe problemy i diagnostyka
$md$),
  ('a6000000-0000-4000-8000-000000000007', 'hdzero-system-cyfrowy', 'hdzero', 'HDZero: cyfrowy system wideo (szkielet)', 'Przykładowa struktura opisu systemu cyfrowego.', 'intermediate', $md$
> **Szkielet artykułu (przykład).** Nie zawiera specyfikacji produktów. Dane techniczne uzupełnij wyłącznie z oficjalnych materiałów producenta.

## Plan artykułu

1. Elementy systemu i zgodność
2. Latanie w grupie: kanały
3. Konfiguracja OSD
4. Typowe problemy i diagnostyka
$md$),
  ('a6000000-0000-4000-8000-000000000008', 'lipo-bezpieczne-ladowanie', 'lipo', 'LiPo: ładowanie i przechowywanie (szkielet)', 'Przykładowa lista zasad bezpiecznego obchodzenia się z bateriami.', 'beginner', $md$
> **Szkielet artykułu (przykład).** Zawsze stosuj się do instrukcji producenta baterii i ładowarki.

## Zasady do opisania

- Nie zostawiaj ładowanych baterii bez nadzoru
- Ładuj na niepalnym podłożu lub w torbie ognioodpornej
- Uszkodzone lub spuchnięte ogniwa wycofaj z użytku
- Przechowuj w napięciu *storage* (zobacz kalkulator baterii w **Tech Labie**)

## Plan artykułu

1. Oznaczenia: liczba ogniw (S), pojemność, C
2. Ładowanie z balanserem
3. Przechowywanie i transport
4. Utylizacja
$md$),
  ('a6000000-0000-4000-8000-000000000009', 'long-range-planowanie', 'long-range', 'Long range: planowanie lotu (szkielet)', 'Przykładowa struktura: zasięg łącza, zapas baterii, failsafe.', 'advanced', $md$
> **Szkielet artykułu (przykład).** Loty poza zasięgiem wzroku mogą być zabronione lub wymagać zezwoleń. Sprawdź aktualne przepisy.

## Plan artykułu

1. Łącze sterowania i wideo: zapas zasięgu
2. Czas lotu z zapasem: kalkulator w **Tech Labie**
3. Failsafe i powrót (GPS Rescue): testy przed lotem
4. Planowanie trasy i pogody
$md$),
  ('a6000000-0000-4000-8000-000000000010', 'freestyle-pierwsze-triki', 'freestyle', 'Freestyle: pierwsze triki (szkielet)', 'Przykładowa ścieżka nauki od lotów w trybie acro.', 'intermediate', $md$
> **Szkielet artykułu (przykład).** Ćwicz najpierw w symulatorze.

## Plan artykułu

1. Tryb acro i ustawienia *rates*
2. Ćwiczenia w symulatorze
3. Pierwsze manewry: *flip*, *roll*, *power loop*
4. Wybór bezpiecznego miejsca (zobacz **Miejscówki** i zastrzeżenia)
$md$),
  ('a6000000-0000-4000-8000-000000000011', 'budowa-pierwszego-drona', 'building', 'Budowa pierwszego drona (szkielet)', 'Przykładowa kolejność montażu i lista narzędzi.', 'intermediate', $md$
> **Szkielet artykułu (przykład).** Zaplanuj części w module **Buildy** i sprawdź koszt oraz wagę w **Tech Labie**.

## Narzędzia

- Lutownica z regulacją temperatury
- Multimetr
- *Smoke stopper* przy pierwszym podłączeniu baterii

## Plan artykułu

1. Dobór części i zgodność (montaż, napięcie)
2. Kolejność montażu
3. Lutowanie: zasilanie, silniki, peryferia
4. Pierwsze uruchomienie i test bez śmigieł
$md$),
  ('a6000000-0000-4000-8000-000000000012', 'diagnostyka-dron-nie-uzbraja', 'troubleshooting', 'Dron się nie uzbraja: diagnostyka (szkielet)', 'Przykładowa tabela objawów i kroków diagnostycznych.', 'beginner', $md$
> **Szkielet artykułu (przykład).** Lista do uzupełnienia na podstawie zweryfikowanych przypadków.

## Kroki do opisania

1. Sprawdź komunikaty blokady uzbrojenia (OSD / konfigurator)
2. Sprawdź kalibrację akcelerometru i kąt pochylenia
3. Sprawdź łącze z aparaturą i przełącznik uzbrojenia
4. Sprawdź ustawienia failsafe

## Do uzupełnienia

- Opis najczęstszych flag blokady
$md$),
  ('a6000000-0000-4000-8000-000000000013', 'bezpieczenstwo-przed-lotem', 'safety', 'Bezpieczeństwo: lista kontrolna przed lotem (szkielet)', 'Przykładowa lista kontrolna przed każdym lotem.', 'beginner', $md$
> **Szkielet artykułu (przykład).** Lista nie zastępuje przepisów ani zdrowego rozsądku.

## Lista kontrolna

- [ ] Miejsce: brak ludzi, zwierząt i infrastruktury w pobliżu
- [ ] Przepisy i strefy lotów sprawdzone w oficjalnych źródłach
- [ ] Śmigła całe i dokręcone
- [ ] Bateria naładowana i nieuszkodzona
- [ ] Failsafe sprawdzony
- [ ] Obserwator (jeśli wymagany)
$md$),
  ('a6000000-0000-4000-8000-000000000014', 'przepisy-od-czego-zaczac', 'regulations', 'Przepisy: od czego zacząć (szkielet)', 'Przykładowa struktura artykułu o przepisach. Obowiązuje aktualne prawo i oficjalne źródła.', 'beginner', $md$
> **Ważne:** to szkielet artykułu, a nie porada prawna. Przepisy dotyczące dronów się zmieniają. **Obowiązuje aktualne prawo i informacje z oficjalnych źródeł** (urząd lotnictwa cywilnego, oficjalne mapy stref lotów). Przed każdym lotem sprawdź aktualne wymagania.

## Plan artykułu

1. Gdzie szukać aktualnych przepisów (oficjalne źródła)
2. Rejestracja operatora i szkolenia: co sprawdzić
3. Strefy lotów i mapy stref
4. Loty FPV a obserwator
5. Ubezpieczenie

## Do uzupełnienia

Treść wyłącznie na podstawie zweryfikowanych, aktualnych źródeł, z datą ostatniej weryfikacji.
$md$)
) as v(id, slug, cat, title, excerpt, level, body)
join c on c.slug = v.cat
on conflict (id) do nothing;
