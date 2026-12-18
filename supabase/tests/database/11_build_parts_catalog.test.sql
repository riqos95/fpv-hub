-- Części wpisane w buildzie trafiają do bazy części (od razu publiczne, niezweryfikowane).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000001aa', 'bp-owner@test.local', '{"username":"bp_owner"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000001ba', 'bp-mod@test.local', '{"username":"bp_mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000001ca', 'bp-alice@test.local', '{"username":"bp_alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000001ea', 'bp-banned@test.local', '{"username":"bp_banned"}', 'authenticated', 'authenticated');
insert into public.account_bans (user_id, reason) values ('00000000-0000-0000-0000-0000000001ea', 'test');
do $$ begin
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  insert into public.user_roles (user_id, role) values
    ('00000000-0000-0000-0000-0000000001aa', 'owner'),
    ('00000000-0000-0000-0000-0000000001ba', 'moderator');
  perform set_config('fpv.allow_owner_change', '', true);
end $$;
insert into public.components (id, category_id, name, manufacturer, verified, status) values
  ('29000000-0000-0000-0000-000000000001', (select id from public.component_categories where slug = 'cameras'), 'Testkamera 9', 'Testcam', true, 'approved');
insert into public.builds (id, author_id, name, category, published_at) values
  ('39000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000001ca', 'Build Alice', '5inch', now());

select has_column('public', 'components', 'from_build', 'components.from_build exists');
select ok(not has_column_privilege('authenticated', 'public.components', 'from_build', 'INSERT'), 'from_build cannot be set by client');
select ok(not has_column_privilege('authenticated', 'public.components', 'from_build', 'UPDATE'), 'from_build cannot be updated by client');
select ok(not has_function_privilege('anon', 'public.add_build_component(text, text, text)', 'EXECUTE'), 'anon cannot call add_build_component');
select ok(not has_function_privilege('authenticated', 'private.find_or_create_build_component(text, text, text, uuid)', 'EXECUTE'), 'helper is private');
select ok(not has_function_privilege('anon', 'public.mod_delete_build_component(uuid)', 'EXECUTE'), 'anon cannot call mod_delete_build_component');

-- ---------------------------------------------------------------- użytkownik
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000001ca","role":"authenticated"}';
select is(public.add_build_component('camera', 'testcam', '  TESTCAM   testkamera 9 '), '29000000-0000-0000-0000-000000000001'::uuid,
  'existing part matched (case, spaces, manufacturer prefix)');
select lives_ok($$ select set_config('t.tern', public.add_build_component('frame', ' GEPRC ', 'GEPRC  Tern-LR40')::text, true) $$, 'new part added');
select is((select name || '|' || manufacturer || '|' || status || '|' || from_build || '|' || verified from public.components where id = current_setting('t.tern')::uuid),
  'Tern-LR40|GEPRC|approved|true|false', 'new part: name without manufacturer, approved, from build, unverified');
select is((select created_by from public.components where id = current_setting('t.tern')::uuid), '00000000-0000-0000-0000-0000000001ca'::uuid, 'creator is the user');
select is((select (price_pln is null and image_path is null and source_url is null and specs = '{}'::jsonb) from public.components where id = current_setting('t.tern')::uuid),
  true, 'no invented data (price, image, source, specs)');
select is(public.add_build_component('frame', 'geprc', 'tern-lr40'), current_setting('t.tern')::uuid, 'same part again is not duplicated');
select isnt(public.add_build_component('other', 'GEPRC', 'Tern-LR40'), current_setting('t.tern')::uuid, 'other category → separate part (accessories)');
select is((select cc.slug from public.components c join public.component_categories cc on cc.id = c.category_id
            where c.from_build and c.name = 'Tern-LR40' and cc.slug <> 'frames'), 'accessories', 'slot other maps to accessories');
select throws_ok($$ select public.add_build_component('frame', '', 'Bez producenta') $$, '22023', null, 'manufacturer required');
select throws_ok($$ select public.add_build_component('frame', 'X', repeat('a', 121)) $$, '22023', null, 'name too long');
select throws_ok($$ select public.add_build_component('wings', 'X', 'Y') $$, '22023', null, 'unknown slot');
select lives_ok($$ insert into public.build_components (build_id, slot, component_id) values ('39000000-0000-0000-0000-000000000001', 'frame', current_setting('t.tern')::uuid) $$,
  'new part can be used in the build');

-- limit: 30 nowych części z buildów na dobę (2 już dodane)
select lives_ok($$ select public.add_build_component('motors', 'Test', 'Silnik ' || g) from generate_series(1, 28) g $$, 'up to 30 new parts a day');
select throws_ok($$ select public.add_build_component('motors', 'Test', 'Silnik 31') $$, 'P0429', 'rate_limited', 'daily limit for new parts');
select lives_ok($$ select public.add_build_component('motors', 'Test', 'Silnik 1') $$, 'matching existing parts does not count');
-- zgłoszenia przez formularz mają własny limit (części z buildów go nie zużywają)
select lives_ok($$ insert into public.components (category_id, name, manufacturer, source_url) values ((select id from public.component_categories where slug = 'motors'), 'Zgłoszony', 'X', 'https://example.com/x') $$,
  'form submissions keep their own limit');
select throws_ok($$ update public.components set from_build = false where id = current_setting('t.tern')::uuid $$, '42501', null, 'user cannot change from_build');
select throws_ok($$ select public.mod_delete_build_component(current_setting('t.tern')::uuid) $$, '42501', null, 'user cannot delete parts');

-- anon widzi nową część publicznie
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.components where id = current_setting('t.tern')::uuid), 1, 'anon sees new part');
select throws_ok($$ select public.add_build_component('frame', 'X', 'Y') $$, '42501', null, 'anon cannot add parts');

-- zablokowany
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000001ea","role":"authenticated"}';
select throws_ok($$ select public.add_build_component('frame', 'X', 'Y') $$, '42501', null, 'banned user cannot add parts');

-- ---------------------------------------------------------------- moderacja
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000001ba","role":"authenticated","aal":"aal1"}';
select throws_ok($$ select public.mod_delete_build_component(current_setting('t.tern')::uuid) $$, '42501', null, 'moderator needs MFA');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000001ba","role":"authenticated","aal":"aal2"}';
select throws_ok($$ select public.mod_delete_build_component('29000000-0000-0000-0000-000000000001') $$, '42501', null, 'moderator cannot delete verified catalog parts');
select throws_ok($$ select public.mod_delete_build_component('29000000-0000-0000-0000-0000000000ff') $$, 'P0002', null, 'missing part');
select lives_ok($$ select public.mod_delete_build_component(current_setting('t.tern')::uuid) $$, 'moderator deletes unverified part from build');
reset role;
select is((select count(*)::int from public.components where id = current_setting('t.tern')::uuid), 0, 'part deleted');
select is((select custom_name || '|' || (component_id is null) from public.build_components where build_id = '39000000-0000-0000-0000-000000000001'),
  'GEPRC Tern-LR40|true', 'build keeps the part as text');
select is((select action from public.admin_audit_log where action = 'component.delete_build_part' and actor_id = '00000000-0000-0000-0000-0000000001ba'),
  'component.delete_build_part', 'deletion audited');

-- owner usuwa dowolną część; buildy nie tracą pozycji
insert into public.build_components (build_id, slot, component_id) values ('39000000-0000-0000-0000-000000000001', 'camera', '29000000-0000-0000-0000-000000000001');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000001aa","role":"authenticated","aal":"aal2"}';
select lives_ok($$ select public.mod_delete_build_component('29000000-0000-0000-0000-000000000001') $$, 'owner deletes a verified part');
reset role;
select is((select custom_name from public.build_components where build_id = '39000000-0000-0000-0000-000000000001' and slot = 'camera'),
  'Testcam Testkamera 9', 'build part falls back to text');

-- ---------------------------------------------------------------- bez sesji (jednorazowe przeniesienie)
select set_config('t.gps', private.find_or_create_build_component('gps', 'Testgps', 'Nowy moduł GPS', '00000000-0000-0000-0000-0000000001ca')::text, true);
select is((select created_by from public.components where id = current_setting('t.gps')::uuid),
  '00000000-0000-0000-0000-0000000001ca'::uuid, 'backfill sets the build author as creator');

select * from finish();
rollback;
