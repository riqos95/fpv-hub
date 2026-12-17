-- Testy uprawnień: zwykły użytkownik, moderator, owner (z MFA i bez).
begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

-- ---------------------------------------------------------------- dane testowe
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@test.local', '{"username":"owner"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'mod@test.local', '{"username":"moderator"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000c', 'alice@test.local', '{"username":"alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000d', 'bob@test.local', '{"username":"Bad Name!"}', 'authenticated', 'authenticated');

-- Na prawdziwym projekcie owner już istnieje: w tej (wycofywanej) transakcji usuwamy go,
-- żeby przetestować bootstrap od zera.
do $$ begin
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  perform set_config('fpv.allow_owner_change', '', true);
end $$;

-- Bootstrap ownera jako service_role.
set local role service_role;
select lives_ok($$ select public.bootstrap_owner('00000000-0000-0000-0000-00000000000a') $$, 'service_role bootstraps the first owner');
select throws_ok($$ select public.bootstrap_owner('00000000-0000-0000-0000-00000000000c') $$, '42501', null, 'second bootstrap is refused');
reset role;

-- Moderator nadany przez ownera z MFA.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated","aal":"aal2"}';
select lives_ok($$ select public.admin_set_role('00000000-0000-0000-0000-00000000000b', 'moderator') $$, 'owner (aal2) grants moderator');
reset role;

-- ---------------------------------------------------------------- profile
select is((select username from public.profiles where id = '00000000-0000-0000-0000-00000000000c'), 'alice', 'profile created by trigger with chosen username');
select matches((select username from public.profiles where id = '00000000-0000-0000-0000-00000000000d'), '^pilot_[0-9a-f]{12}$', 'invalid username replaced with generated one');

-- ---------------------------------------------------------------- zwykły użytkownik (alice)
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated","aal":"aal1"}';

select lives_ok($$ update public.profiles set bio = 'Latam freestyle' where id = '00000000-0000-0000-0000-00000000000c' $$, 'user updates own profile');
select is((select bio from public.profiles where id = '00000000-0000-0000-0000-00000000000c'), 'Latam freestyle', 'own profile change persisted');

update public.profiles set bio = 'hacked' where id = '00000000-0000-0000-0000-00000000000d';
select isnt((select bio from public.profiles where id = '00000000-0000-0000-0000-00000000000d'), 'hacked', 'user cannot update someone else''s profile');

select throws_ok($$ delete from public.profiles where id = '00000000-0000-0000-0000-00000000000d' $$, '42501', null, 'user cannot delete another profile');
select throws_ok($$ delete from public.profiles where id = '00000000-0000-0000-0000-00000000000c' $$, '42501', null, 'user cannot delete profile directly (only via account deletion)');
select throws_ok($$ insert into public.profiles (id, username) values (gen_random_uuid(), 'fake') $$, '42501', null, 'user cannot insert profiles');
select throws_ok($$ update public.profiles set id = gen_random_uuid() where id = '00000000-0000-0000-0000-00000000000c' $$, '42501', null, 'user cannot change profile id (column privilege)');
select throws_ok($$ update public.profiles set created_at = now() - interval '1 year' where id = '00000000-0000-0000-0000-00000000000c' $$, '42501', null, 'user cannot change created_at');

select throws_ok($$ insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-00000000000c', 'owner') $$, '42501', null, 'user cannot grant self owner via table');
select throws_ok($$ insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-00000000000c', 'moderator') $$, '42501', null, 'user cannot grant self moderator via table');
select throws_ok($$ update public.user_roles set role = 'moderator' $$, '42501', null, 'user cannot update roles');
select throws_ok($$ delete from public.user_roles $$, '42501', null, 'user cannot delete roles');
select is((select count(*)::int from public.user_roles), 0, 'user cannot read other users'' roles');

select throws_ok($$ select public.admin_set_role('00000000-0000-0000-0000-00000000000c', 'moderator') $$, '42501', null, 'user cannot call admin_set_role');
select throws_ok($$ select public.admin_ban_user('00000000-0000-0000-0000-00000000000d', 'spam spam') $$, '42501', null, 'user cannot ban');
select throws_ok($$ select public.bootstrap_owner('00000000-0000-0000-0000-00000000000c') $$, '42501', null, 'user cannot call bootstrap_owner');
select throws_ok($$ select public.recover_owner('00000000-0000-0000-0000-00000000000c') $$, '42501', null, 'user cannot call recover_owner');

select is((select count(*)::int from public.admin_audit_log), 0, 'user cannot read audit log');
select throws_ok($$ insert into public.admin_audit_log (action) values ('forged') $$, '42501', null, 'user cannot write audit log');
select throws_ok($$ insert into public.account_bans (user_id, reason) values ('00000000-0000-0000-0000-00000000000d', 'nope nope') $$, '42501', null, 'user cannot insert bans directly');
reset role;

-- ---------------------------------------------------------------- moderator
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated","aal":"aal2"}';
select throws_ok($$ select public.admin_set_role('00000000-0000-0000-0000-00000000000c', 'moderator') $$, '42501', null, 'moderator cannot change roles');
select throws_ok($$ update public.user_roles set role = 'moderator' where role = 'owner' $$, '42501', null, 'moderator cannot touch owner role via table');
select throws_ok($$ select public.admin_ban_user('00000000-0000-0000-0000-00000000000a', 'take over') $$, '42501', null, 'moderator cannot ban owner');
select lives_ok($$ select public.admin_ban_user('00000000-0000-0000-0000-00000000000d', 'spam links') $$, 'moderator (aal2) bans a regular user');
select is((select count(*)::int from public.admin_audit_log), 0, 'moderator cannot read audit log');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated","aal":"aal1"}';
select throws_ok($$ select public.admin_unban_user('00000000-0000-0000-0000-00000000000d') $$, '42501', 'MFA (aal2) required', 'moderator without MFA cannot run admin operations');
reset role;

-- Zbanowany użytkownik nie edytuje profilu.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated","aal":"aal1"}';
update public.profiles set bio = 'still here' where id = '00000000-0000-0000-0000-00000000000d';
select isnt((select bio from public.profiles where id = '00000000-0000-0000-0000-00000000000d'), 'still here', 'banned user cannot edit profile');
reset role;

-- ---------------------------------------------------------------- owner
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.admin_audit_log), 0, 'owner without MFA cannot read audit log');
select throws_ok($$ select public.admin_set_role('00000000-0000-0000-0000-00000000000c', 'moderator') $$, '42501', 'MFA (aal2) required', 'owner without MFA cannot change roles');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated","aal":"aal2"}';
select ok((select count(*) from public.admin_audit_log where action = 'user_roles.insert') >= 2, 'owner with MFA reads audit log (role grants recorded)');
select ok(exists (select 1 from public.admin_audit_log where action = 'account_bans.insert' and target_id = '00000000-0000-0000-0000-00000000000d'), 'ban recorded in audit log');
select throws_ok($$ update public.admin_audit_log set action = 'x' $$, '42501', null, 'owner cannot edit audit log');
select throws_ok($$ delete from public.admin_audit_log $$, '42501', null, 'owner cannot delete audit log');
select throws_ok($$ select public.admin_set_role('00000000-0000-0000-0000-00000000000a', 'moderator') $$, '42501', null, 'owner cannot demote self');
reset role;

-- Nawet uprzywilejowana sesja SQL nie usunie konta ownera ani nie zmodyfikuje logu.
select throws_ok($$ delete from auth.users where id = '00000000-0000-0000-0000-00000000000a' $$, '42501', null, 'owner account cannot be deleted (cascade blocked by owner protection)');

select * from finish();
rollback;
