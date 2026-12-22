-- Odwiedziny: zliczanie osób i odsłon, roboty i zespół pominięte, odczyt tylko dla ownera z MFA.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
delete from private.visit_days; delete from private.visit_items; delete from private.visit_seen; delete from private.visit_salts;

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a9', 'v-owner@test.local', '{"username":"v_owner"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b9', 'v-mod@test.local', '{"username":"v_mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c9', 'v-user@test.local', '{"username":"v_user"}', 'authenticated', 'authenticated');
do $$ begin
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000a9', 'owner'), ('00000000-0000-0000-0000-0000000000b9', 'moderator');
  perform set_config('fpv.allow_owner_change', '', true);
end $$;

create function pg_temp.visit(p_ip text, p_agent text, p_path text, p_ref text default null, p_src text default null) returns void language plpgsql as $$
begin
  perform set_config('request.headers', jsonb_build_object('cf-connecting-ip', p_ip, 'user-agent', p_agent)::text, true);
  perform public.track_visit(p_path, p_ref, p_src);
end $$;
create function pg_temp.day_sum() returns text language sql security definer as $$ select coalesce(sum(visitors), 0) || '/' || coalesce(sum(views), 0) from private.visit_days $$;
create function pg_temp.src() returns text language sql security definer as $$ select string_agg(key || '=' || total, ',' order by key) from private.visit_items where kind = 'source' $$;
create function pg_temp.pages() returns text language sql security definer as $$ select string_agg(key || '=' || total, ',' order by key) from private.visit_items where kind = 'page' $$;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.visit('1.1.1.1', 'Mozilla iPhone', '/pl');
select pg_temp.visit('1.1.1.1', 'Mozilla iPhone', '/pl/builds/123');
select is(pg_temp.day_sum(), '1/2', 'same person: one visitor, two views');
select pg_temp.visit('2.2.2.2', 'Mozilla iPhone', '/en/auth/register', 'www.tiktok.com');
select pg_temp.visit('3.3.3.3', 'Mozilla musical_ly', '/');
select pg_temp.visit('4.4.4.4', 'Mozilla', '/pl/zupelnie/nieznane', 'eviltiktok.com');
select pg_temp.visit('5.5.5.5', 'Mozilla', '/pl', 'www.google.pl');
select pg_temp.visit('6.6.6.6', 'Mozilla', '/pl', null, 'app');
select is(pg_temp.day_sum(), '6/7', 'other people counted');
select is(pg_temp.src(), 'app=1,direct=1,other=1,search=1,tiktok=2', 'sources');
select is(pg_temp.pages(), 'builds=1,home=4,other=1,register=1', 'sections, never raw addresses');
select pg_temp.visit('2a00:f41:1:2:aaaa::1', 'Mozilla v6', '/pl/quiz');
select pg_temp.visit('2a00:f41:1:2:bbbb::9', 'Mozilla v6', '/pl/quiz');
select is(pg_temp.day_sum(), '7/9', 'IPv6: same network and browser is one person');
select pg_temp.visit('7.7.7.7', 'Googlebot/2.1', '/pl');
select pg_temp.visit('7.7.7.7', 'HeadlessChrome', '/pl');
select pg_temp.visit('7.7.7.7', '', '/pl');
select is(pg_temp.day_sum(), '7/9', 'robots ignored');
select throws_ok($$ select public.admin_visit_stats() $$, '42501', null, 'guest cannot read');
select throws_ok($$ select * from private.visit_days $$, '42501', null, 'tables are private');

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","aal":"aal2","sub":"00000000-0000-0000-0000-0000000000c9"}', true);
select throws_ok($$ select public.admin_visit_stats() $$, '42501', null, 'user cannot read');
select set_config('request.jwt.claims', '{"role":"authenticated","aal":"aal2","sub":"00000000-0000-0000-0000-0000000000b9"}', true);
select throws_ok($$ select public.admin_visit_stats() $$, '42501', null, 'moderator cannot read');
select pg_temp.visit('8.8.8.8', 'Mozilla', '/pl');
select is(pg_temp.day_sum(), '7/9', 'staff not counted');
select set_config('request.jwt.claims', '{"role":"authenticated","aal":"aal1","sub":"00000000-0000-0000-0000-0000000000a9"}', true);
select throws_ok($$ select public.admin_visit_stats() $$, '42501', null, 'owner needs MFA');
select set_config('request.jwt.claims', '{"role":"authenticated","aal":"aal2","sub":"00000000-0000-0000-0000-0000000000a9"}', true);
select is(jsonb_array_length(public.admin_visit_stats() -> 'days'), 30, 'owner reads 30 days');
select is(public.admin_visit_stats() -> 'days' -> 29 ->> 'visitors', '7', 'today is last');
reset role;
select ok(not exists (select 1 from private.visit_seen s where encode(s.visitor, 'escape') like '%1.1.1.1%'), 'no address stored');

select set_config('request.jwt.claims', '{"role":"anon"}', true);
-- Zmiana dnia: stara sól i skróty znikają, liczby zostają.
update private.visit_days set day = day - 1; update private.visit_items set day = day - 1;
update private.visit_seen set day = day - 1; update private.visit_salts set day = day - 1;
select pg_temp.visit('1.1.1.1', 'Mozilla iPhone', '/pl');
select is((select count(*)::int from private.visit_seen), 1, 'yesterday''s hashes deleted');
select is((select count(*)::int from private.visit_salts), 1, 'yesterday''s salt deleted');
select is(pg_temp.day_sum(), '8/10', 'daily totals kept');
select pg_temp.visit('1.1.1.1', 'Mozilla iPhone', '/pl') from generate_series(1, 250);
select is((select views from private.visit_days order by day desc limit 1), 200, 'views per person are capped');
select * from finish();
rollback;
