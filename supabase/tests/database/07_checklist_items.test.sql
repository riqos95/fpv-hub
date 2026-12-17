-- Lista kontrolna: własne punkty tylko dla właściciela, walidacja, limity, blokada konta.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000c7', 't-alice7@test.local', '{"username":"t_alice7"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d7', 't-bob7@test.local', '{"username":"t_bob7"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e7', 't-banned7@test.local', '{"username":"t_banned7"}', 'authenticated', 'authenticated');
insert into public.account_bans (user_id, reason) values ('00000000-0000-0000-0000-0000000000e7', 'test');

select has_table('public', 'checklist_items', 'checklist_items exists');
select ok(not has_table_privilege('anon', 'public.checklist_items', 'SELECT'), 'anon cannot read');
select ok(not has_column_privilege('authenticated', 'public.checklist_items', 'user_id', 'INSERT'), 'user_id cannot be set by client');
select ok(not has_column_privilege('authenticated', 'public.checklist_items', 'section', 'UPDATE'), 'section cannot be updated');

-- ---------------------------------------------------------------- Alice: dodawanie
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c7","role":"authenticated"}';
select lives_ok($$ insert into public.checklist_items (section, label) values ('pack', '  Zapasowe gogle  ') $$, 'alice adds own item');
select is((select count(*)::int from public.checklist_items where label = 'Zapasowe gogle'), 1, 'label is trimmed');
select is((select user_id from public.checklist_items where label = 'Zapasowe gogle'), '00000000-0000-0000-0000-0000000000c7'::uuid, 'owner set from session');
select throws_ok($$ insert into public.checklist_items (section, label) values ('cooking', 'x') $$, '23514', null, 'unknown section rejected');
select throws_ok($$ insert into public.checklist_items (section, label) values ('pack', '   ') $$, '23514', null, 'blank label rejected');
select throws_ok($$ insert into public.checklist_items (section, label) values ('pack', repeat('a', 121)) $$, '23514', null, 'label over 120 chars rejected');
select lives_ok($$ update public.checklist_items set label = 'Gogle + kabel' where label = 'Zapasowe gogle' $$, 'alice edits own item');
select is((select count(*)::int from public.checklist_items where label = 'Gogle + kabel'), 1, 'edit saved');

-- ---------------------------------------------------------------- Bob: brak dostępu do cudzych punktów
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d7","role":"authenticated"}';
select is((select count(*)::int from public.checklist_items), 0, 'bob sees no foreign items');
update public.checklist_items set label = 'hacked' where label = 'Gogle + kabel';
delete from public.checklist_items where label = 'Gogle + kabel';
reset role;
select is((select count(*)::int from public.checklist_items where label = 'Gogle + kabel'), 1, 'bob cannot edit or delete alice''s item');

-- ---------------------------------------------------------------- zablokowane konto
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e7","role":"authenticated"}';
select throws_ok($$ insert into public.checklist_items (section, label) values ('pack', 'x') $$, '42501', null, 'banned user cannot add items');

-- ---------------------------------------------------------------- limity
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c7","role":"authenticated"}';
select lives_ok($$ insert into public.checklist_items (section, label) select 'preflight', 'punkt ' || g from generate_series(1, 29) g $$, 'alice adds up to 30 items in an hour');
select throws_ok($$ insert into public.checklist_items (section, label) values ('preflight', 'za szybko') $$, 'P0429', 'rate_limited', 'hourly rate limit');
reset role;
update public.checklist_items set created_at = now() - interval '2 hours' where user_id = '00000000-0000-0000-0000-0000000000c7';
insert into public.checklist_items (user_id, section, label)
  select '00000000-0000-0000-0000-0000000000c7', 'postflight', 'stary ' || g from generate_series(1, 10) g;
update public.checklist_items set created_at = now() - interval '2 hours' where user_id = '00000000-0000-0000-0000-0000000000c7';
set local role authenticated;
select is((select count(*)::int from public.checklist_items), 40, 'alice has 40 items');
select throws_ok($$ insert into public.checklist_items (section, label) values ('pack', 'czterdziesty pierwszy') $$, 'P0413', 'checklist_full', 'max 40 items per user');
select lives_ok($$ delete from public.checklist_items where label = 'Gogle + kabel' $$, 'alice deletes own item');
select lives_ok($$ insert into public.checklist_items (section, label) values ('pack', 'znowu jest miejsce') $$, 'after delete there is room again');

select * from finish();
rollback;
