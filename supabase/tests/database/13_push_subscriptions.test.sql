-- Powiadomienia na telefon: własne urządzenia, dozwolone adresy, przejęcie urządzenia, funkcje tylko dla serwera.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a7', 'p-a@test.local', '{"username":"p_alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b7', 'p-b@test.local', '{"username":"p_bob"}', 'authenticated', 'authenticated');

create function pg_temp.save(p_endpoint text) returns void language sql as $$
  select public.save_push_subscription(p_endpoint, repeat('A', 87), repeat('B', 22), 'pl') $$;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select public.save_push_subscription('https://fcm.googleapis.com/x', repeat('A', 87), repeat('B', 22), 'pl') $$, '42501', null, 'anon cannot save');
select throws_ok($$ select * from public.push_subscriptions $$, '42501', null, 'anon cannot read');

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a7"}', true);
select lives_ok($$ select pg_temp.save('https://fcm.googleapis.com/fcm/send/a') $$, 'google accepted');
select lives_ok($$ select pg_temp.save('https://web.push.apple.com/a') $$, 'apple accepted');
select lives_ok($$ select pg_temp.save('https://updates.push.services.mozilla.com/wpush/v2/a') $$, 'mozilla accepted');
select lives_ok($$ select pg_temp.save('https://wns2-par02p.notify.windows.com/w/?token=a') $$, 'microsoft accepted');
select throws_ok($$ select pg_temp.save('https://evil.example/fcm.googleapis.com/') $$, '23514', null, 'unknown host rejected');
select throws_ok($$ select pg_temp.save('http://fcm.googleapis.com/a') $$, '23514', null, 'http rejected');
select throws_ok($$ select pg_temp.save('https://fcm.googleapis.com@evil.example/a') $$, '23514', null, 'userinfo trick rejected');
select throws_ok($$ select pg_temp.save('https://evilpush.apple.com/a') $$, '23514', null, 'lookalike host rejected');
select throws_ok($$ insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ('00000000-0000-0000-0000-0000000000a7', 'https://fcm.googleapis.com/z', repeat('A', 87), repeat('B', 22)) $$, '42501', null, 'no direct insert');
select throws_ok($$ select public.push_payload(1, null) $$, '42501', null, 'payload only for the server');
select throws_ok($$ select public.push_forget(array[]::uuid[]) $$, '42501', null, 'forget only for the server');
select is((select count(*)::int from public.push_subscriptions), 4, 'owner sees own devices');
select is((select public.send_test_push()), false, 'test push without configuration does not fail');
select throws_ok($$ select public.send_test_push() $$, 'P0429', null, 'test push is rate limited');

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000b7"}', true);
select is((select count(*)::int from public.push_subscriptions), 0, 'others see nothing');
select lives_ok($$ delete from public.push_subscriptions $$, 'delete affects only own rows');
select lives_ok($$ select pg_temp.save('https://fcm.googleapis.com/fcm/send/a') $$, 'same device, other account');
select is((select count(*)::int from public.push_subscriptions), 1, 'device moved to the new account');
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a7"}', true);
select is((select count(*)::int from public.push_subscriptions), 3, 'previous account lost the device');
select lives_ok($$ select pg_temp.save('https://fcm.googleapis.com/fcm/send/n' || g) from generate_series(1, 12) g $$, 'many devices');
select is((select count(*)::int from public.push_subscriptions), 10, 'at most 10 devices');

-- Komentarz zapisuje się mimo braku konfiguracji wysyłki, a treść powiadomienia jest poprawna.
reset role;
insert into public.posts (id, author_id, body, published_at) values ('60000000-0000-0000-0000-0000000000a7', '00000000-0000-0000-0000-0000000000a7', 'post', now());
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000b7"}', true);
select lives_ok($$ insert into public.comments (post_id, body) values ('60000000-0000-0000-0000-0000000000a7', E'Fajny\n\nlot') $$, 'comment works without push config');

reset role;
select is(
  (select public.push_payload(n.id, null) - 'subscriptions' from public.notifications n where n.recipient_id = '00000000-0000-0000-0000-0000000000a7' and n.type = 'comment'),
  '{"type":"comment","actor":"p_bob","snippet":"Fajny lot","path":"/community/post/60000000-0000-0000-0000-0000000000a7"}'::jsonb,
  'payload content');
select is(jsonb_array_length(public.push_payload(null, '00000000-0000-0000-0000-0000000000a7') -> 'subscriptions'), 10, 'payload lists devices');
select * from finish();
rollback;
