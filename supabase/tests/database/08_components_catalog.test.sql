-- Baza części: zgłoszenia użytkowników (pending), widoczność, limity, moderacja z MFA.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a8', 'k-owner@test.local', '{"username":"k_owner"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b8', 'k-mod@test.local', '{"username":"k_mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c8', 'k-alice@test.local', '{"username":"k_alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d8', 'k-bob@test.local', '{"username":"k_bob"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e8', 'k-banned@test.local', '{"username":"k_banned"}', 'authenticated', 'authenticated');
insert into public.account_bans (user_id, reason) values ('00000000-0000-0000-0000-0000000000e8', 'test');
do $$ begin
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  insert into public.user_roles (user_id, role) values
    ('00000000-0000-0000-0000-0000000000a8', 'owner'),
    ('00000000-0000-0000-0000-0000000000b8', 'moderator');
  perform set_config('fpv.allow_owner_change', '', true);
end $$;

select has_column('public', 'components', 'source_url', 'components.source_url exists');
select has_column('public', 'components', 'status', 'components.status exists');
select ok(not has_column_privilege('authenticated', 'public.components', 'status', 'INSERT'), 'status cannot be set by client');
select ok(not has_column_privilege('authenticated', 'public.components', 'status', 'UPDATE'), 'status cannot be updated by client');
select ok(not has_column_privilege('authenticated', 'public.components', 'reviewed_by', 'UPDATE'), 'reviewed_by cannot be updated by client');
select ok(not has_function_privilege('anon', 'public.mod_review_component(uuid, boolean, text)', 'EXECUTE'), 'anon cannot call mod_review_component');

-- ---------------------------------------------------------------- zgłoszenie użytkownika
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c8","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.components (category_id, name, manufacturer) values ((select id from public.component_categories where slug = 'motors'), 'Bez źródła', 'X') $$, '42501', null, 'submission requires a source link');
select throws_ok($$ insert into public.components (category_id, name, manufacturer, source_url) values ((select id from public.component_categories where slug = 'motors'), 'Zły link', 'X', 'http://example.com') $$, '23514', null, 'source link must be https');
select throws_ok($$ insert into public.components (category_id, name, manufacturer, source_url) values ((select id from public.component_categories where slug = 'motors'), 'Zły link', 'X', 'javascript:alert(1)') $$, '23514', null, 'javascript: link rejected');
select lives_ok($$ insert into public.components (id, category_id, name, manufacturer, specs, source_url, verified, is_demo, price_pln)
  values ('28000000-0000-0000-0000-000000000001', (select id from public.component_categories where slug = 'motors'), '  Testowy silnik  ', 'Test', '{"kv":1950}', 'https://example.com/silnik', true, true, 99) $$,
  'alice submits a part');
reset role;
select is((select status from public.components where id = '28000000-0000-0000-0000-000000000001'), 'pending', 'submission is pending');
select is((select verified from public.components where id = '28000000-0000-0000-0000-000000000001'), false, 'submission cannot be marked verified');
select is((select is_demo from public.components where id = '28000000-0000-0000-0000-000000000001'), false, 'submission cannot be marked demo');
select is((select price_pln from public.components where id = '28000000-0000-0000-0000-000000000001'), 99::numeric, 'submission keeps the price given by the user');
select is((select image_path from public.components where id = '28000000-0000-0000-0000-000000000001'), null, 'submission image cleared');
select is((select name from public.components where id = '28000000-0000-0000-0000-000000000001'), 'Testowy silnik', 'name trimmed');
select is((select created_by from public.components where id = '28000000-0000-0000-0000-000000000001'), '00000000-0000-0000-0000-0000000000c8'::uuid, 'creator from session');

-- ---------------------------------------------------------------- widoczność
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.components where id = '28000000-0000-0000-0000-000000000001'), 0, 'anon does not see pending part');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d8","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.components where id = '28000000-0000-0000-0000-000000000001'), 0, 'other user does not see pending part');
update public.components set name = 'hacked' where id = '28000000-0000-0000-0000-000000000001';
delete from public.components where id = '28000000-0000-0000-0000-000000000001';
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c8","role":"authenticated","aal":"aal1"}';
select is((select name from public.components where id = '28000000-0000-0000-0000-000000000001'), 'Testowy silnik', 'author sees own pending part; others cannot change it');
update public.components set name = 'Zmienione' where id = '28000000-0000-0000-0000-000000000001';
select is((select name from public.components where id = '28000000-0000-0000-0000-000000000001'), 'Testowy silnik', 'author cannot edit a submission');
select throws_ok($$ insert into public.component_reviews (component_id, rating, body) values ('28000000-0000-0000-0000-000000000001', 5, 'Super') $$, '42501', null, 'no reviews for unapproved part');
select throws_ok($$ select public.mod_review_component('28000000-0000-0000-0000-000000000001', true, null) $$, '42501', null, 'user cannot approve');

-- ---------------------------------------------------------------- zablokowany
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e8","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.components (category_id, name, manufacturer, source_url) values ((select id from public.component_categories where slug = 'motors'), 'X', 'X', 'https://example.com') $$, '42501', null, 'banned user cannot submit');

-- ---------------------------------------------------------------- moderacja
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated","aal":"aal1"}';
select throws_ok($$ select public.mod_review_component('28000000-0000-0000-0000-000000000001', true, null) $$, '42501', null, 'moderator without MFA cannot approve');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.components where id = '28000000-0000-0000-0000-000000000001'), 1, 'staff sees pending part');
select throws_ok($$ select public.mod_review_component('28000000-0000-0000-0000-000000000001', false, 'x') $$, '22023', null, 'rejection needs a reason');
select lives_ok($$ select public.mod_review_component('28000000-0000-0000-0000-000000000001', true, null) $$, 'moderator with MFA approves');
select throws_ok($$ select public.mod_review_component('28000000-0000-0000-0000-000000000001', false, 'jednak nie') $$, '22023', null, 'cannot review twice');
reset role;
select is((select status from public.components where id = '28000000-0000-0000-0000-000000000001'), 'approved', 'part approved');
select is((select reviewed_by from public.components where id = '28000000-0000-0000-0000-000000000001'), '00000000-0000-0000-0000-0000000000b8'::uuid, 'reviewer recorded');
select ok(exists (select 1 from public.admin_audit_log where action = 'component.approve' and target_id = '28000000-0000-0000-0000-000000000001'), 'approval audited');
select is((select count(*)::int from public.notifications where recipient_id = '00000000-0000-0000-0000-0000000000c8' and type = 'component_approved'), 1, 'author notified');

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.components where id = '28000000-0000-0000-0000-000000000001'), 1, 'anon sees approved part');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c8","role":"authenticated","aal":"aal1"}';
delete from public.components where id = '28000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.components where id = '28000000-0000-0000-0000-000000000001'), 1, 'author cannot delete approved part');
select lives_ok($$ insert into public.component_reviews (component_id, rating, body) values ('28000000-0000-0000-0000-000000000001', 5, 'Dobry silnik') $$, 'reviews allowed once approved');

-- ---------------------------------------------------------------- odrzucenie i usuwanie własnego
select lives_ok($$ insert into public.components (id, category_id, name, manufacturer, source_url)
  values ('28000000-0000-0000-0000-000000000002', (select id from public.component_categories where slug = 'frames'), 'Rama testowa', 'Test', 'https://example.com/rama') $$, 'alice submits second part');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated","aal":"aal2"}';
select lives_ok($$ select public.mod_review_component('28000000-0000-0000-0000-000000000002', false, 'Brak danych u producenta') $$, 'moderator rejects');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c8","role":"authenticated","aal":"aal1"}';
select is((select rejection_reason from public.components where id = '28000000-0000-0000-0000-000000000002'), 'Brak danych u producenta', 'author sees rejection reason');
select lives_ok($$ delete from public.components where id = '28000000-0000-0000-0000-000000000002' $$, 'author deletes rejected part');
reset role;
select is((select count(*)::int from public.components where id = '28000000-0000-0000-0000-000000000002'), 0, 'rejected part deleted');
select ok(exists (select 1 from public.admin_audit_log where action = 'component.reject' and target_id = '28000000-0000-0000-0000-000000000002'), 'rejection audited');

-- ---------------------------------------------------------------- moderator nie rozpatruje własnego
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b8","role":"authenticated","aal":"aal2"}';
select lives_ok($$ insert into public.components (id, category_id, name, manufacturer, source_url)
  values ('28000000-0000-0000-0000-000000000003', (select id from public.component_categories where slug = 'frames'), 'Rama moda', 'Test', 'https://example.com/r') $$, 'moderator can submit');
select is((select status from public.components where id = '28000000-0000-0000-0000-000000000003'), 'pending', 'moderator submission is pending');
select throws_ok($$ select public.mod_review_component('28000000-0000-0000-0000-000000000003', true, null) $$, '42501', null, 'moderator cannot approve own submission');

-- ---------------------------------------------------------------- owner z MFA dodaje od razu zatwierdzone
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a8","role":"authenticated","aal":"aal2"}';
select lives_ok($$ insert into public.components (id, category_id, name, manufacturer, source_url, verified)
  values ('28000000-0000-0000-0000-000000000004', (select id from public.component_categories where slug = 'frames'), 'Rama ownera', 'Test', 'https://example.com/o', true) $$, 'owner adds part');
select is((select status from public.components where id = '28000000-0000-0000-0000-000000000004'), 'approved', 'owner part approved immediately');
select lives_ok($$ select public.mod_review_component('28000000-0000-0000-0000-000000000003', true, null) $$, 'owner approves moderator submission');

-- ---------------------------------------------------------------- części buildu: tylko zatwierdzone
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d8","role":"authenticated","aal":"aal1"}';
select lives_ok($$ insert into public.components (id, category_id, name, manufacturer, source_url)
  values ('28000000-0000-0000-0000-000000000005', (select id from public.component_categories where slug = 'frames'), 'Rama boba', 'Test', 'https://example.com/b') $$, 'bob submits part');
select lives_ok($$ insert into public.builds (id, name, category) values ('38000000-0000-0000-0000-000000000001', 'Build boba', '5inch') $$, 'bob creates build');
select throws_ok($$ insert into public.build_components (build_id, slot, component_id) values ('38000000-0000-0000-0000-000000000001', 'frame', '28000000-0000-0000-0000-000000000005') $$, '42501', null, 'pending part cannot be used in a build');
select lives_ok($$ insert into public.build_components (build_id, slot, component_id) values ('38000000-0000-0000-0000-000000000001', 'frame', '28000000-0000-0000-0000-000000000004') $$, 'approved part can be used in a build');

-- ---------------------------------------------------------------- limity
select lives_ok($$ insert into public.components (category_id, name, manufacturer, source_url)
  select (select id from public.component_categories where slug = 'props'), 'Śmigło ' || g, 'Test', 'https://example.com/' || g from generate_series(1, 9) g $$, 'bob submits up to 10 a day');
select throws_ok($$ insert into public.components (category_id, name, manufacturer, source_url) values ((select id from public.component_categories where slug = 'props'), 'Jedenaste', 'Test', 'https://example.com/11') $$, 'P0429', 'rate_limited', 'daily submission limit');

select * from finish();
rollback;
