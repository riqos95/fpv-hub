-- Wspólne loty: dobrowolność, prywatność, odległości, blokady.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
insert into auth.users (id, email, raw_user_meta_data, aud, role)
select ('00000000-0000-0000-0000-0000000' || (93000 + n))::uuid, 'crew-' || n || '@test.local', jsonb_build_object('username', 'crew_' || n), 'authenticated', 'authenticated'
  from generate_series(1, 6) n;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000' || (93000 + n))::uuid $$;
create function pg_temp.act(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', pg_temp.u(n), 'aal', 'aal2')::text, true) $$;
create function pg_temp.city(p text) returns int language sql as $$ select id from public.cities where name = p order by population desc limit 1 $$;
create function pg_temp.near(r int) returns text language sql as $$
  select coalesce(string_agg(username || ':' || coalesce(distance_km::text, '-'), ',' order by distance_km nulls last, username), '') from public.crew_nearby(r) where username like 'crew\_%' $$;
insert into public.user_roles (user_id, role) values (pg_temp.u(6), 'moderator');

select is((select count(*)::int from public.cities where name in ('Mokotów', 'Fordon', 'Warsaw')), 0, 'no districts or English names');
select is((select region from public.cities where name = 'Białystok'), 'podlaskie', 'regions in Polish');
select is((select count(*)::int from public.cities where name in ('Bielsko-Biała', 'Goniądz', 'Bożków')), 3, 'GeoNames typos fixed');

set local role authenticated;
select pg_temp.act(1);
select throws_ok($$ insert into public.crew_profiles (user_id, city_id) values (auth.uid(), 1) $$, '42501', null, 'no direct insert');
select throws_ok($$ insert into public.cities values (1, 'x', 'x', 'x', 0, 0, 1) $$, '42501', null, 'city list is read-only');
select throws_ok($$ select public.set_crew(1) $$, '23503', null, 'unknown city');
select throws_ok($$ select public.set_crew(pg_temp.city('Warszawa'), repeat('a', 201)) $$, '23514', null, 'note too long');
select lives_ok($$ select public.set_crew(pg_temp.city('Warszawa'), '  Weekendy ') $$, 'turn on');
select is((select note from public.crew_profiles), 'Weekendy', 'note trimmed');
select pg_temp.act(2);
select public.set_crew(pg_temp.city('Kraków'), '   ');
select is((select note from public.crew_profiles), null, 'empty note stored as null');
select is((select count(*)::int from public.crew_profiles), 1, 'table shows only own row');
select pg_temp.act(3);
select public.set_crew(pg_temp.city('Pruszków'));
select is(pg_temp.near(50), 'crew_1:15', 'within 50 km');
select is(pg_temp.near(null), 'crew_1:15,crew_2:242', 'whole country, nearest first, without me');
select pg_temp.act(4);
select is(pg_temp.near(null), 'crew_1:-,crew_2:-,crew_3:-', 'without own city: list without distances');
select is(pg_temp.near(50), '', 'radius needs own city');
select is(public.crew_city(pg_temp.u(1)), 'Warszawa', 'city on profile');
select is(public.crew_city(pg_temp.u(4)), null, 'not looking: nothing on profile');

-- Blokada ukrywa w obie strony
insert into public.user_blocks (blocked_id) values (pg_temp.u(1));
select is(pg_temp.near(null) || coalesce(public.crew_city(pg_temp.u(1)), ''), 'crew_2:-,crew_3:-', 'I do not see a person I blocked');
select pg_temp.act(4);
select public.set_crew(pg_temp.city('Łódź'));
select pg_temp.act(1);
select is(pg_temp.near(null) || coalesce(public.crew_city(pg_temp.u(4)), ''), 'crew_3:15,crew_2:252', 'and they do not see me');

-- Konto zablokowane przez moderację
reset role;
insert into public.account_bans (user_id, reason) values (pg_temp.u(2), 'test');
set local role authenticated;
select is(pg_temp.near(null), 'crew_3:15', 'banned account hidden');
select pg_temp.act(2);
select throws_ok($$ select public.set_crew(pg_temp.city('Kraków')) $$, '42501', null, 'banned account cannot edit');
select lives_ok($$ select public.set_crew(null) $$, 'but can turn off');
select is((select count(*)::int from public.crew_profiles), 0, 'turning off deletes the entry');
reset role;

-- Moderacja
select pg_temp.act(6);
set local role authenticated;
select lives_ok($$ select public.mod_reset_profile(pg_temp.u(3), 'obraźliwa notatka') $$, 'profile reset');
reset role;
select is((select count(*)::int from public.crew_profiles where user_id = pg_temp.u(3)), 0, 'reset removes the entry');

set local role anon;
select throws_ok($$ select * from public.crew_nearby() $$, '42501', null, 'guest cannot list');
select throws_ok($$ select public.crew_city('00000000-0000-0000-0000-000000093001') $$, '42501', null, 'guest cannot see the city');
select throws_ok($$ select * from public.crew_profiles $$, '42501', null, 'guest cannot read the table');
reset role;
delete from auth.users where id = pg_temp.u(1);
select is((select count(*)::int from public.crew_profiles where user_id = pg_temp.u(1)), 0, 'deleted account removes the entry');
select * from finish();
rollback;
