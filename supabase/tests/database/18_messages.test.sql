-- Wiadomości prywatne: tylko dwie strony rozmowy, limity, blokady, zgłoszenia.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
insert into auth.users (id, email, raw_user_meta_data, aud, role)
select ('00000000-0000-0000-0000-0000000' || (92000 + n))::uuid, 'pm-' || n || '@test.local', jsonb_build_object('username', 'pm_' || n), 'authenticated', 'authenticated'
  from generate_series(1, 25) n;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000' || (92000 + n))::uuid $$;
create function pg_temp.act(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', pg_temp.u(n), 'aal', 'aal2')::text, true) $$;
create function pg_temp.pings(n int) returns int language sql security definer as $$
  select count(*)::int from public.notifications where recipient_id = pg_temp.u(n) and type = 'message' $$;
create function pg_temp.age(p interval) returns void language sql security definer as $$
  update public.messages set created_at = created_at - p; update private.message_presence set seen_at = seen_at - p $$;
insert into public.user_roles (user_id, role) values (pg_temp.u(9), 'moderator');

set local role authenticated;
select pg_temp.act(1);
select throws_ok($$ insert into public.messages (sender_id, recipient_id, body) values (pg_temp.u(2), pg_temp.u(1), 'x') $$, '42501', null, 'no direct insert');
select throws_ok($$ select read_at from public.messages $$, '42501', null, 'read time is private');
select throws_ok($$ select public.send_message(pg_temp.u(1), 'x') $$, '22023', null, 'not to yourself');
select throws_ok($$ select public.send_message(pg_temp.u(2), '   ') $$, '23514', null, 'empty rejected');
select throws_ok($$ select public.send_message(pg_temp.u(2), repeat('a', 2001)) $$, '23514', null, 'too long rejected');
select lives_ok($$ select public.send_message(pg_temp.u(2), ' Hej! ') $$, 'send');
select public.send_message(pg_temp.u(2), 'Druga');
select is(pg_temp.pings(2), 1, 'one phone notification per sender');
select is(public.unread_message_count(), 0, 'sender has nothing unread');

select pg_temp.act(3);
select is((select count(*)::int from public.messages), 0, 'third person sees nothing');
select is((select count(*)::int from public.sync_messages(pg_temp.u(1), 0)), 0, 'third person syncs nothing');
select pg_temp.act(9);
select is((select count(*)::int from public.messages) + (select count(*)::int from public.my_conversations()), 0, 'moderator with MFA sees nothing');

select pg_temp.act(2);
select is(public.unread_message_count(), 2, 'recipient has two unread');
select results_eq($$ select username, last_body, last_mine, unread from public.my_conversations() $$, $$ values ('pm_1', 'Druga', false, 2) $$, 'conversation list');
select results_eq($$ select body from public.sync_messages(pg_temp.u(1), 0) $$, $$ values ('Hej!'), ('Druga') $$, 'open conversation, trimmed, in order');
select is(public.unread_message_count(), 0, 'opening marks as read');
select is(pg_temp.pings(2), 0, 'and clears the notification');
delete from public.messages;
select is((select count(*)::int from public.messages), 2, 'recipient cannot delete');
select pg_temp.act(1);
select public.send_message(pg_temp.u(2), 'Na żywo');
select is(pg_temp.pings(2), 0, 'no phone notification while the conversation is open');
delete from public.messages where body = 'Na żywo';
select is((select count(*)::int from public.messages), 2, 'sender deletes own message');

-- Zgłoszenie
select throws_ok($$ select public.report_message((select min(id) from public.messages), 'spam') $$, '42501', null, 'cannot report own message');
select pg_temp.act(3);
select throws_ok($$ select public.report_message(1, 'spam') $$, '42501', null, 'outsider cannot report');
select pg_temp.act(2);
select lives_ok($$ select public.report_message((select min(id) from public.messages), 'abuse', 'proszę sprawdzić') $$, 'recipient reports');
select lives_ok($$ select public.report_message((select max(id) from public.messages), 'abuse') $$, 'second message joins the open report');
select is((select evidence from public.reports where profile_id = pg_temp.u(1)), E'Hej!\n---\nDruga', 'moderation gets copies of reported messages only');
select throws_ok($$ insert into public.reports (target_type, profile_id, reason, evidence) values ('profile', pg_temp.u(3), 'spam', 'fałsz') $$, '42501', null, 'evidence cannot be forged');

-- Blokada
insert into public.user_blocks (blocked_id) values (pg_temp.u(1));
select throws_ok($$ select public.send_message(pg_temp.u(1), 'x') $$, 'P0403', null, 'blocker cannot write either');
select pg_temp.act(1);
select is((select count(*)::int from public.user_blocks), 0, 'blocked person does not see the block');
select throws_ok($$ select public.send_message(pg_temp.u(2), 'x') $$, 'P0403', null, 'blocked');

-- Limity
select lives_ok($$ select public.send_message(pg_temp.u(n), 'hej') from generate_series(3, 16) n $$, '15 new people a day');
select throws_ok($$ select public.send_message(pg_temp.u(17), 'hej') $$, 'P0429', null, 'the 16th waits');
select lives_ok($$ select public.send_message(pg_temp.u(3), 'dalej') from generate_series(1, 4) $$, 'existing conversation goes on');
select throws_ok($$ select public.send_message(pg_temp.u(3), 'x') $$, 'P0429', null, '20 per minute');
select pg_temp.age('2 days');
select lives_ok($$ select public.send_message(pg_temp.u(17), 'hej') $$, 'next day works');
reset role;
select is((select public.push_payload(id) - 'subscriptions' from public.notifications where recipient_id = pg_temp.u(17) and type = 'message'),
          '{"type":"message","actor":"pm_1","snippet":null,"path":"/messages/pm_1"}'::jsonb, 'push without the text');
insert into public.account_bans (user_id, reason) values (pg_temp.u(1), 'test');
set local role authenticated;
select throws_ok($$ select public.send_message(pg_temp.u(3), 'x') $$, '42501', null, 'banned account cannot write');
reset role;
set local role anon;
select throws_ok($$ select * from public.messages $$, '42501', null, 'guest has no access');
select throws_ok($$ select * from public.my_conversations() $$, '42501', null, 'guest cannot list');
reset role;
delete from auth.users where id = pg_temp.u(1);
select is((select count(*)::int from public.messages), 0, 'deleted account removes its messages');
select * from finish();
rollback;
