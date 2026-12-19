-- Cena części z buildów: mediana z opublikowanych, nieukrytych buildów.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000002ca', 'cp-alice@test.local', '{"username":"cp_alice"}', 'authenticated', 'authenticated');
insert into public.components (id, category_id, name, manufacturer, status) values
  ('2a000000-0000-0000-0000-000000000001', (select id from public.component_categories where slug = 'frames'), 'Rama cenowa', 'Cena', 'approved'),
  ('2a000000-0000-0000-0000-000000000002', (select id from public.component_categories where slug = 'frames'), 'Rama bez cen', 'Cena', 'approved');
insert into public.builds (id, author_id, name, category, published_at, hidden_at) values
  ('3a000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000002ca', 'B1', '5inch', now(), null),
  ('3a000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000002ca', 'B2', '5inch', now(), null),
  ('3a000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000002ca', 'B3', '5inch', now(), null),
  ('3a000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000002ca', 'Szkic', '5inch', null, null),
  ('3a000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000002ca', 'Ukryty', '5inch', now(), now());
insert into public.build_components (build_id, slot, component_id, price_pln) values
  ('3a000000-0000-0000-0000-000000000001', 'frame', '2a000000-0000-0000-0000-000000000001', 100),
  ('3a000000-0000-0000-0000-000000000002', 'frame', '2a000000-0000-0000-0000-000000000001', 180),
  ('3a000000-0000-0000-0000-000000000003', 'frame', '2a000000-0000-0000-0000-000000000001', 1000),
  ('3a000000-0000-0000-0000-000000000004', 'frame', '2a000000-0000-0000-0000-000000000001', 1),
  ('3a000000-0000-0000-0000-000000000005', 'frame', '2a000000-0000-0000-0000-000000000001', 1),
  ('3a000000-0000-0000-0000-000000000001', 'other', '2a000000-0000-0000-0000-000000000002', null);
-- Trigger wstawiania czyści pola moderacji, więc ukrywamy osobno.
update public.builds set hidden_at = now() where id = '3a000000-0000-0000-0000-000000000005';
select ok((select hidden_at is not null from public.builds where id = '3a000000-0000-0000-0000-000000000005'), 'build 5 is hidden');

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  (select price_median::text || '|' || build_count from public.component_build_prices(array['2a000000-0000-0000-0000-000000000001'::uuid])),
  '180.00|3', 'median of published, visible builds only (drafts and hidden ignored)');
select is((select count(*)::int from public.component_build_prices(array['2a000000-0000-0000-0000-000000000002'::uuid])), 0,
  'no row without prices');
select is((select count(*)::int from public.component_build_prices(array[]::uuid[])), 0, 'empty input');
reset role;

select * from finish();
rollback;
