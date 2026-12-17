-- Uwagi („Zgłoś uwagę”): wysyła każdy, czyta i obsługuje tylko staff z MFA; limity i audyt.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000aa', 'f-owner@test.local', '{"username":"f_owner"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000ba', 'f-mod@test.local', '{"username":"f_mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000ca', 'f-alice@test.local', '{"username":"f_alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000ea', 'f-banned@test.local', '{"username":"f_banned"}', 'authenticated', 'authenticated');
insert into public.account_bans (user_id, reason) values ('00000000-0000-0000-0000-0000000000ea', 'test');
do $$ begin
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  insert into public.user_roles (user_id, role) values
    ('00000000-0000-0000-0000-0000000000aa', 'owner'),
    ('00000000-0000-0000-0000-0000000000ba', 'moderator');
  perform set_config('fpv.allow_owner_change', '', true);
end $$;

select has_table('public', 'feedback', 'feedback exists');
select ok(not has_table_privilege('anon', 'public.feedback', 'SELECT'), 'anon cannot read feedback');
select ok(not has_column_privilege('authenticated', 'public.feedback', 'user_id', 'INSERT'), 'user_id cannot be set by client');
select ok(not has_column_privilege('authenticated', 'public.feedback', 'status', 'INSERT'), 'status cannot be set by client');
select ok(not has_table_privilege('authenticated', 'public.feedback', 'UPDATE'), 'no direct updates');
select ok(not has_table_privilege('authenticated', 'public.feedback', 'DELETE'), 'no direct deletes');
select ok(not has_function_privilege('anon', 'public.mod_set_feedback_status(uuid, boolean)', 'EXECUTE'), 'anon cannot call mod_set_feedback_status');
select ok(not has_function_privilege('anon', 'public.mod_delete_feedback(uuid)', 'EXECUTE'), 'anon cannot call mod_delete_feedback');

-- ---------------------------------------------------------------- niezalogowany
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select lives_ok($$ insert into public.feedback (kind, body, page_path) values ('idea', '  Dodajcie tryb ciemny  ', '/pl/builds') $$, 'guest sends feedback');
select throws_ok($$ insert into public.feedback (kind, body) values ('spam', 'treść uwagi') $$, '23514', null, 'unknown kind rejected');
select throws_ok($$ insert into public.feedback (kind, body) values ('bug', '  ab ') $$, '23514', null, 'too short body rejected');
select throws_ok($$ insert into public.feedback (kind, body) values ('bug', repeat('a', 2001)) $$, '23514', null, 'too long body rejected');
select throws_ok($$ insert into public.feedback (kind, body, page_path) values ('bug', 'zła ścieżka', 'https://evil.example') $$, '23514', null, 'external page path rejected');
select throws_ok($$ insert into public.feedback (kind, body, page_path) values ('bug', 'zła ścieżka', '/a"><script>') $$, '23514', null, 'path with markup rejected');
select throws_ok($$ select count(*) from public.feedback $$, '42501', null, 'guest cannot read feedback');
reset role;
select is((select body from public.feedback where page_path = '/pl/builds'), 'Dodajcie tryb ciemny', 'body is trimmed');
select ok((select user_id is null and status = 'new' from public.feedback where page_path = '/pl/builds'), 'guest feedback is anonymous and new');

-- ---------------------------------------------------------------- zalogowany użytkownik
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000ca","role":"authenticated"}';
select lives_ok($$ insert into public.feedback (kind, body) values ('bug', 'Nie działa przycisk X') $$, 'alice sends feedback');
select is((select count(*)::int from public.feedback), 0, 'alice cannot read feedback (even own)');
select throws_ok($$ select public.mod_set_feedback_status((select id from public.feedback limit 1), true) $$, '42501', null, 'alice cannot handle feedback');
reset role;
select is((select user_id from public.feedback where body = 'Nie działa przycisk X'), '00000000-0000-0000-0000-0000000000ca'::uuid, 'author set from session');

-- limit: 10 na dobę dla zalogowanego
set local role authenticated;
select lives_ok($$ insert into public.feedback (kind, body) select 'other', 'uwaga numer ' || g from generate_series(1, 9) g $$, 'alice sends up to 10 a day');
select throws_ok($$ insert into public.feedback (kind, body) values ('other', 'jedenasta uwaga') $$, 'P0429', 'rate_limited', 'daily limit for users');

-- zablokowany
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000ea","role":"authenticated"}';
select throws_ok($$ insert into public.feedback (kind, body) values ('bug', 'zablokowany pisze') $$, '42501', null, 'banned user cannot send feedback');

-- limit: 30 na godzinę dla wszystkich niezalogowanych razem
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select lives_ok($$ insert into public.feedback (kind, body) select 'other', 'gość numer ' || g from generate_series(1, 29) g $$, 'guests send up to 30 an hour');
select throws_ok($$ insert into public.feedback (kind, body) values ('other', 'gość za dużo') $$, 'P0429', 'rate_limited', 'hourly limit for guests');

-- ---------------------------------------------------------------- staff
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000ba","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.feedback), 0, 'moderator without MFA cannot read');
select throws_ok($$ select public.mod_set_feedback_status((select id from public.feedback limit 1), true) $$, '42501', null, 'moderator without MFA cannot handle');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000ba","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.feedback), 40, 'moderator with MFA reads all feedback (1 + 10 + 29)');
select lives_ok($$ select public.mod_set_feedback_status((select id from public.feedback where body = 'Nie działa przycisk X'), true) $$, 'moderator marks feedback done');
select is((select status from public.feedback where body = 'Nie działa przycisk X'), 'done', 'status is done');
select is((select handled_by from public.feedback where body = 'Nie działa przycisk X'), '00000000-0000-0000-0000-0000000000ba'::uuid, 'handled_by recorded');
select lives_ok($$ select public.mod_set_feedback_status((select id from public.feedback where body = 'Nie działa przycisk X'), false) $$, 'moderator reopens feedback');
select ok((select status = 'new' and handled_by is null and handled_at is null from public.feedback where body = 'Nie działa przycisk X'), 'reopened feedback is new again');
select throws_ok($$ select public.mod_set_feedback_status('00000000-0000-4000-8000-000000000000', true) $$, 'P0002', null, 'missing feedback reported');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000aa","role":"authenticated","aal":"aal2"}';
select lives_ok($$ select public.mod_delete_feedback((select id from public.feedback where body = 'gość numer 1')) $$, 'owner deletes spam feedback');
select is((select count(*)::int from public.feedback where body = 'gość numer 1'), 0, 'feedback deleted');
reset role;
select ok(exists (select 1 from public.admin_audit_log where action = 'feedback.done'), 'done audited');
select ok(exists (select 1 from public.admin_audit_log where action = 'feedback.reopen'), 'reopen audited');
select ok(exists (select 1 from public.admin_audit_log where action = 'feedback.delete' and old_data ->> 'body' = 'gość numer 1'), 'delete audited with body excerpt');

select * from finish();
rollback;
