-- Rangi: punkty liczy tylko baza; limity dzienne, ukrywanie, usuwanie, awans ogłaszany raz.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a8', 'r-a@test.local', '{"username":"r_alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b8', 'r-b@test.local', '{"username":"r_bob"}', 'authenticated', 'authenticated');
create function pg_temp.pts() returns int language sql security definer as $$
  select points from public.profiles where username = 'r_alice' $$;
create function pg_temp.promos() returns int language sql security definer as $$
  select count(*)::int from public.notifications where recipient_id = '00000000-0000-0000-0000-0000000000a8' and type = 'rank' $$;

select is((select array_agg(private.rank_level(x) order by x) from unnest(array[0, 19, 20, 59, 60, 7999, 8000]) x), array[0, 0, 1, 1, 2, 8, 9]::smallint[], 'thresholds');

-- Użytkownik nie dopisze sobie punktów.
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a8"}', true);
select throws_ok($$ update public.profiles set points = 9999 where id = '00000000-0000-0000-0000-0000000000a8' $$, '42501', null, 'points are not writable');
select throws_ok($$ select private.refresh_points('00000000-0000-0000-0000-0000000000a8') $$, '42501', null, 'helper is private');
select throws_ok($$ insert into public.notifications (recipient_id, type, detail) values ('00000000-0000-0000-0000-0000000000a8', 'rank', 'rank_9') $$, '42501', null, 'cannot forge a promotion');
reset role;

insert into public.builds (id, author_id, name, category, published_at) values ('60000000-0000-0000-0000-0000000000a8', '00000000-0000-0000-0000-0000000000a8', 'b', 'whoop', now());
select is(pg_temp.pts(), 15, 'build = 15');
insert into public.builds (author_id, name, category) values ('00000000-0000-0000-0000-0000000000a8', 'szkic', 'whoop');
select is(pg_temp.pts(), 15, 'draft = 0');
insert into public.builds (author_id, name, category, published_at, copied_from) values ('00000000-0000-0000-0000-0000000000a8', 'kopia', 'whoop', now(), '60000000-0000-0000-0000-0000000000a8');
select is(pg_temp.pts(), 15, 'copy = 0');
select is(pg_temp.promos(), 0, 'no promotion yet');
insert into public.posts (id, author_id, body, published_at) values ('60000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000a8', 'p', now());
select is(pg_temp.pts(), 20, 'post = 5');
select is(pg_temp.promos(), 1, 'promotion announced');

insert into public.reactions (user_id, post_id, kind) values ('00000000-0000-0000-0000-0000000000a8', '60000000-0000-0000-0000-0000000000b8', 'like');
select is(pg_temp.pts(), 20, 'own reaction = 0');
insert into public.reactions (user_id, post_id, kind) values ('00000000-0000-0000-0000-0000000000b8', '60000000-0000-0000-0000-0000000000b8', 'like');
select is(pg_temp.pts(), 23, 'reaction from someone = 3');
insert into public.build_ratings (build_id, user_id, rating) values ('60000000-0000-0000-0000-0000000000a8', '00000000-0000-0000-0000-0000000000b8', 5);
select is(pg_temp.pts(), 28, 'high rating = 5');
update public.build_ratings set rating = 3 where build_id = '60000000-0000-0000-0000-0000000000a8';
select is(pg_temp.pts(), 23, 'rating lowered below 4 = 0');

update public.posts set hidden_at = now() where id = '60000000-0000-0000-0000-0000000000b8';
select is(pg_temp.pts(), 15, 'hidden post loses its points and reactions');
update public.posts set hidden_at = null where id = '60000000-0000-0000-0000-0000000000b8';
select is(pg_temp.pts(), 23, 'restored');
select is(pg_temp.promos(), 1, 'the same promotion is announced once');

insert into public.comments (author_id, post_id, body) select '00000000-0000-0000-0000-0000000000a8', '60000000-0000-0000-0000-0000000000b8', 'k' || i from generate_series(1, 5) i;
select is(pg_temp.pts(), 33, 'comments = 2 each');
insert into public.spots (author_id, name, terrain, public_lat, public_lng) values
  ('00000000-0000-0000-0000-0000000000a8', 'spot 1', 'field', 52, 21), ('00000000-0000-0000-0000-0000000000a8', 'spot 2', 'field', 52, 21), ('00000000-0000-0000-0000-0000000000a8', 'spot 3', 'field', 52, 21);
select is(pg_temp.pts(), 53, 'daily limit: 50 for own content + 3 received');
delete from public.posts where id = '60000000-0000-0000-0000-0000000000b8';
select is(pg_temp.pts(), 45, 'deleting a post removes it with its comments and reactions');
select lives_ok($$ delete from auth.users where id = '00000000-0000-0000-0000-0000000000a8' $$, 'account with content can be deleted');
select * from finish();
rollback;
