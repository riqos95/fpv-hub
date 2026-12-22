-- Powiadomienie o nowym użytkowniku: tylko właściciel, bez kont testowych, nie blokuje rejestracji.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

create function pg_temp.join_as(p_n int, p_email text) returns void language sql as $$
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values (('00000000-0000-0000-0000-0000000' || lpad(p_n::text, 5, '0'))::uuid, p_email, jsonb_build_object('username', 'nu_' || p_n), 'authenticated', 'authenticated') $$;
create function pg_temp.cnt(p_n int) returns int language sql security definer as $$
  select count(*)::int from public.notifications where type = 'new_user' and actor_id = ('00000000-0000-0000-0000-0000000' || lpad(p_n::text, 5, '0'))::uuid $$;

select pg_temp.join_as(90001, 'nu-owner@test.local');
do $$ begin
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-000000090001', 'owner');
  perform set_config('fpv.allow_owner_change', '', true);
end $$;

select lives_ok($$ select pg_temp.join_as(90002, 'nu-b@test.local') $$, 'signup works');
select is(pg_temp.cnt(90002), 1, 'exactly one notification');
select is((select private.role_of(recipient_id)::text from public.notifications where type = 'new_user' and actor_id = '00000000-0000-0000-0000-000000090002'), 'owner', 'only the owner gets it');
select is((select public.push_payload(id) ->> 'path' from public.notifications where type = 'new_user' and actor_id = '00000000-0000-0000-0000-000000090002'), '/u/nu_90002', 'opens the new profile');
select pg_temp.join_as(90003, 'fpvtest-x-1@example.com');
select is(pg_temp.cnt(90003), 0, 'automated test accounts are silent');

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-000000090002"}', true);
select is((select count(*)::int from public.notifications where type = 'new_user'), 0, 'other users do not see it');
reset role;

delete from auth.users where id = '00000000-0000-0000-0000-000000090002';
select is(pg_temp.cnt(90002), 0, 'deleted account takes the notification away');
select lives_ok($$ select pg_temp.join_as(n, 'nu' || n || '@test.local') from generate_series(90010, 90034) n $$, 'mass signup is not blocked');
select cmp_ok((select count(*)::int from public.notifications where type = 'new_user' and created_at > now() - interval '1 hour'), '<=', 20, 'hourly brake');
select * from finish();
rollback;
