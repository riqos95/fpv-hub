-- =============================================================================
-- Dane PRZYKŁADOWE (is_demo = true): ogólne komponenty i buildy do pokazania działania
-- katalogu, porównywarki i szacowania kosztów. To NIE są prawdziwe produkty ani
-- specyfikacje producentów: nazwy są opisowe („Przykładowy silnik 2207 1950KV”),
-- producent to „Przykładowy producent”, ceny są orientacyjne.
-- Skrypt jest idempotentny (stałe UUID, on conflict do nothing).
-- Usunięcie wszystkich danych przykładowych:
--   delete from public.builds where is_demo; delete from public.components where is_demo;
-- =============================================================================

with c as (select slug, id from public.component_categories)
insert into public.components (id, category_id, name, manufacturer, specs, price_pln, description, compatibility, is_demo)
select v.id::uuid, c.id, v.name, 'Przykładowy producent', v.specs::jsonb, v.price, v.descr, v.compat, true
from (values
  ('d0000000-0000-4000-8000-000000000001', 'frames', 'Przykładowa rama freestyle 5"', '{"prop_size_in":5,"wheelbase_mm":225,"arm_thickness_mm":5,"weight_g":120,"material":"włókno węglowe"}', 180, 'Przykładowa rama typu true-X do latania freestyle.', 'Śmigła do 5,1"; elektronika 30,5×30,5 i 20×20 mm.'),
  ('d0000000-0000-4000-8000-000000000002', 'frames', 'Przykładowa rama Long Range 7"', '{"prop_size_in":7,"wheelbase_mm":315,"arm_thickness_mm":5.5,"weight_g":185,"material":"włókno węglowe"}', 260, 'Przykładowa rama do lotów na dystans.', 'Śmigła 7"; elektronika 30,5×30,5 mm.'),
  ('d0000000-0000-4000-8000-000000000003', 'frames', 'Przykładowa rama whoop 65 mm', '{"prop_size_in":1.2,"wheelbase_mm":65,"weight_g":5,"material":"tworzywo"}', 40, 'Przykładowa rama z osłonami do lotów w pomieszczeniach.', 'Silniki 0702–0802; płytki AIO whoop.'),
  ('d0000000-0000-4000-8000-000000000011', 'motors', 'Przykładowy silnik 2207 1950KV', '{"stator":"2207","kv":1950,"cells":"6S","weight_g":32,"mount":"16×16 mm M3"}', 85, 'Przykładowy silnik do 5" na 6S.', 'Śmigła 5"; zasilanie 6S.'),
  ('d0000000-0000-4000-8000-000000000012', 'motors', 'Przykładowy silnik 2807 1300KV', '{"stator":"2807","kv":1300,"cells":"6S","weight_g":50,"mount":"19×19 mm M3"}', 110, 'Przykładowy silnik do 7" Long Range.', 'Śmigła 7"; zasilanie 6S.'),
  ('d0000000-0000-4000-8000-000000000013', 'motors', 'Przykładowy silnik 0802 19000KV', '{"stator":"0802","kv":19000,"cells":"1S","weight_g":2.5,"mount":"2 otwory"}', 45, 'Przykładowy silnik do whoopa.', 'Śmigła 31–40 mm; zasilanie 1S.'),
  ('d0000000-0000-4000-8000-000000000021', 'flight-controllers', 'Przykładowy kontroler lotu F7 30×30', '{"mcu":"F7","mount":"30,5×30,5 mm","input_cells":"3–6S","aio":false,"blackbox":true}', 220, 'Przykładowy kontroler lotu do buildów 5–7".', 'ESC 4w1 30,5×30,5 mm.'),
  ('d0000000-0000-4000-8000-000000000022', 'flight-controllers', 'Przykładowa płytka AIO whoop 1S', '{"mcu":"F4","mount":"25,5×25,5 mm","input_cells":"1S","aio":true,"blackbox":false}', 160, 'Przykładowy kontroler z wbudowanymi ESC i odbiornikiem.', 'Ramy whoop 65–75 mm.'),
  ('d0000000-0000-4000-8000-000000000031', 'esc', 'Przykładowy ESC 4w1 55A', '{"current_a":55,"input_cells":"3–6S","mount":"30,5×30,5 mm","firmware":"AM32"}', 240, 'Przykładowy regulator 4w1.', 'Kontrolery lotu 30,5×30,5 mm.'),
  ('d0000000-0000-4000-8000-000000000041', 'props', 'Przykładowe śmigła 5,1×3,0 (3 łopaty)', '{"size_in":5.1,"pitch_in":3,"blades":3,"weight_g":4.2}', 20, 'Przykładowy komplet śmigieł do 5" (cena za 4 szt.).', 'Silniki 22xx–23xx, wał 5 mm.'),
  ('d0000000-0000-4000-8000-000000000042', 'props', 'Przykładowe śmigła 7×4 (2 łopaty)', '{"size_in":7,"pitch_in":4,"blades":2,"weight_g":7}', 30, 'Przykładowy komplet śmigieł do 7" (cena za 4 szt.).', 'Silniki 28xx.'),
  ('d0000000-0000-4000-8000-000000000043', 'props', 'Przykładowe śmigła 31 mm (whoop)', '{"size_in":1.2,"blades":3,"weight_g":0.3}', 12, 'Przykładowe śmigła do whoopa (cena za 4 szt.).', 'Silniki 0702–0802.'),
  ('d0000000-0000-4000-8000-000000000051', 'cameras', 'Przykładowa kamera analogowa micro', '{"video_system":"analog","size":"micro (19 mm)","fov_deg":150,"weight_g":6}', 110, 'Przykładowa kamera analogowa.', 'VTX analogowe.'),
  ('d0000000-0000-4000-8000-000000000052', 'cameras', 'Przykładowa kamera cyfrowa nano', '{"video_system":"cyfrowy","size":"nano (14 mm)","fov_deg":155,"weight_g":4}', 0, 'Przykładowa kamera w zestawie z cyfrowym VTX (cena w VTX).', 'Wyłącznie z przykładowym cyfrowym VTX.'),
  ('d0000000-0000-4000-8000-000000000061', 'vtx', 'Przykładowy VTX analogowy 1 W', '{"video_system":"analog","max_power_mw":1000,"mount":"20×20 mm","weight_g":8}', 130, 'Przykładowy nadajnik analogowy 5,8 GHz.', 'Kamery analogowe; antena 5,8 GHz.'),
  ('d0000000-0000-4000-8000-000000000062', 'vtx', 'Przykładowy zestaw cyfrowy (VTX + kamera)', '{"video_system":"cyfrowy","max_power_mw":700,"mount":"20×20 mm","weight_g":30}', 900, 'Przykładowy cyfrowy system wideo (wartości orientacyjne).', 'Gogle tego samego systemu.'),
  ('d0000000-0000-4000-8000-000000000071', 'receivers', 'Przykładowy odbiornik 2,4 GHz', '{"protocol":"ELRS","frequency":"2,4 GHz","telemetry":true,"weight_g":1}', 60, 'Przykładowy odbiornik nano.', 'Nadajniki ELRS 2,4 GHz.'),
  ('d0000000-0000-4000-8000-000000000072', 'receivers', 'Przykładowy odbiornik 868/915 MHz', '{"protocol":"ELRS","frequency":"868/915 MHz","telemetry":true,"weight_g":2}', 80, 'Przykładowy odbiornik dalekiego zasięgu.', 'Nadajniki ELRS 900 MHz.'),
  ('d0000000-0000-4000-8000-000000000081', 'antennas', 'Przykładowa antena 5,8 GHz RHCP', '{"frequency":"5,8 GHz","connector":"u.FL","polarization":"RHCP","gain_dbi":2}', 35, 'Przykładowa antena wideo.', 'VTX z gniazdem u.FL.'),
  ('d0000000-0000-4000-8000-000000000091', 'gps', 'Przykładowy moduł GPS 10 Hz', '{"compass":false,"constellations":"GPS, Galileo, GLONASS","weight_g":7}', 90, 'Przykładowy GPS do funkcji powrotu i telemetrii.', 'Wolny port UART w kontrolerze lotu.'),
  ('d0000000-0000-4000-8000-000000000101', 'batteries', 'Przykładowa bateria LiPo 6S 1100 mAh', '{"cells":6,"capacity_mah":1100,"chemistry":"LiPo","c_rating":120,"connector":"XT60","weight_g":180}', 170, 'Przykładowy pakiet do 5" freestyle.', 'Buildy 5" na 6S.'),
  ('d0000000-0000-4000-8000-000000000102', 'batteries', 'Przykładowa bateria Li-ion 6S 3000 mAh', '{"cells":6,"capacity_mah":3000,"chemistry":"Li-ion","c_rating":10,"connector":"XT60","weight_g":300}', 320, 'Przykładowy pakiet do lotów długodystansowych.', 'Buildy 7" Long Range.'),
  ('d0000000-0000-4000-8000-000000000103', 'batteries', 'Przykładowa bateria LiHV 1S 300 mAh', '{"cells":1,"capacity_mah":300,"chemistry":"LiHV","c_rating":30,"connector":"BT2.0","weight_g":7}', 25, 'Przykładowy pakiet do whoopa.', 'Whoopy 1S.'),
  ('d0000000-0000-4000-8000-000000000111', 'goggles', 'Przykładowe gogle analogowe', '{"video_system":"analog","display":"LCD","weight_g":400}', 600, 'Przykładowe gogle do odbioru analogowego.', 'VTX analogowe 5,8 GHz.'),
  ('d0000000-0000-4000-8000-000000000121', 'radios', 'Przykładowa aparatura ELRS', '{"protocol":"ELRS 2,4 GHz","gimbals":"hallotronowe","form_factor":"klasyczna"}', 550, 'Przykładowa aparatura z wbudowanym modułem.', 'Odbiorniki ELRS 2,4 GHz.'),
  ('d0000000-0000-4000-8000-000000000131', 'chargers', 'Przykładowa ładowarka 2×100 W', '{"channels":2,"max_power_w":200,"input":"AC/DC"}', 350, 'Przykładowa ładowarka dwukanałowa.', 'Pakiety 1–6S.'),
  ('d0000000-0000-4000-8000-000000000141', 'accessories', 'Przykładowe paski do baterii (2 szt.)', '{"type":"paski"}', 15, 'Przykładowe akcesorium.', null)
) as v(id, slug, name, specs, price, descr, compat)
join c on c.slug = v.slug
on conflict (id) do nothing;

-- Przykładowe buildy (bez autora: pokazywane jako „FPV HUB, przykład”).
insert into public.builds (id, author_id, name, category, purpose, video_system, control_system, weight_g, description, published_at, is_demo)
values
  ('d1000000-0000-4000-8000-000000000001', null, 'Przykładowy freestyle 5" (analog)', '5inch', 'freestyle', 'analog', 'elrs', 650,
   'Przykładowy build pokazujący, jak opisać konfigurację. Masa i koszt są orientacyjne.', now(), true),
  ('d1000000-0000-4000-8000-000000000002', null, 'Przykładowy Long Range 7"', '7inch', 'long_range', 'dji_o4', 'elrs', 900,
   'Przykładowy build do lotów na dystans z GPS i baterią Li-ion. Wartości orientacyjne.', now(), true),
  ('d1000000-0000-4000-8000-000000000003', null, 'Przykładowy whoop 65 mm', 'whoop', 'indoor', 'analog', 'elrs', 25,
   'Przykładowy mały dron do nauki w domu. Wartości orientacyjne.', now(), true)
on conflict (id) do nothing;

insert into public.build_components (build_id, slot, component_id, quantity, position)
select v.build_id::uuid, v.slot, v.component_id::uuid, v.qty, v.pos
from (values
  ('d1000000-0000-4000-8000-000000000001', 'frame',    'd0000000-0000-4000-8000-000000000001', 1, 0),
  ('d1000000-0000-4000-8000-000000000001', 'fc',       'd0000000-0000-4000-8000-000000000021', 1, 1),
  ('d1000000-0000-4000-8000-000000000001', 'esc',      'd0000000-0000-4000-8000-000000000031', 1, 2),
  ('d1000000-0000-4000-8000-000000000001', 'motors',   'd0000000-0000-4000-8000-000000000011', 4, 3),
  ('d1000000-0000-4000-8000-000000000001', 'props',    'd0000000-0000-4000-8000-000000000041', 1, 4),
  ('d1000000-0000-4000-8000-000000000001', 'camera',   'd0000000-0000-4000-8000-000000000051', 1, 5),
  ('d1000000-0000-4000-8000-000000000001', 'vtx',      'd0000000-0000-4000-8000-000000000061', 1, 6),
  ('d1000000-0000-4000-8000-000000000001', 'receiver', 'd0000000-0000-4000-8000-000000000071', 1, 7),
  ('d1000000-0000-4000-8000-000000000001', 'antenna',  'd0000000-0000-4000-8000-000000000081', 1, 8),
  ('d1000000-0000-4000-8000-000000000001', 'battery',  'd0000000-0000-4000-8000-000000000101', 1, 9),
  ('d1000000-0000-4000-8000-000000000002', 'frame',    'd0000000-0000-4000-8000-000000000002', 1, 0),
  ('d1000000-0000-4000-8000-000000000002', 'fc',       'd0000000-0000-4000-8000-000000000021', 1, 1),
  ('d1000000-0000-4000-8000-000000000002', 'esc',      'd0000000-0000-4000-8000-000000000031', 1, 2),
  ('d1000000-0000-4000-8000-000000000002', 'motors',   'd0000000-0000-4000-8000-000000000012', 4, 3),
  ('d1000000-0000-4000-8000-000000000002', 'props',    'd0000000-0000-4000-8000-000000000042', 1, 4),
  ('d1000000-0000-4000-8000-000000000002', 'vtx',      'd0000000-0000-4000-8000-000000000062', 1, 5),
  ('d1000000-0000-4000-8000-000000000002', 'receiver', 'd0000000-0000-4000-8000-000000000072', 1, 6),
  ('d1000000-0000-4000-8000-000000000002', 'gps',      'd0000000-0000-4000-8000-000000000091', 1, 7),
  ('d1000000-0000-4000-8000-000000000002', 'battery',  'd0000000-0000-4000-8000-000000000102', 1, 8),
  ('d1000000-0000-4000-8000-000000000003', 'frame',    'd0000000-0000-4000-8000-000000000003', 1, 0),
  ('d1000000-0000-4000-8000-000000000003', 'fc',       'd0000000-0000-4000-8000-000000000022', 1, 1),
  ('d1000000-0000-4000-8000-000000000003', 'motors',   'd0000000-0000-4000-8000-000000000013', 4, 2),
  ('d1000000-0000-4000-8000-000000000003', 'props',    'd0000000-0000-4000-8000-000000000043', 1, 3),
  ('d1000000-0000-4000-8000-000000000003', 'battery',  'd0000000-0000-4000-8000-000000000103', 2, 4)
) as v(build_id, slot, component_id, qty, pos)
where not exists (select 1 from public.build_components bc where bc.build_id = v.build_id::uuid);
