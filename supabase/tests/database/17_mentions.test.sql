-- Oznaczenia @nick: tylko istniejące osoby, powiadomienie po publikacji, bez duplikatów i nadużyć.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role)
select ('00000000-0000-0000-0000-0000000' || (91000 + n))::uuid, 'mn-' || n || '@test.local', jsonb_build_object('username', 'mn_' || n), 'authenticated', 'authenticated'
  from generate_series(1, 45) n;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000' || (91000 + n))::uuid $$;
create function pg_temp.cnt(n int, t text default 'mention') returns int language sql security definer as $$
  select count(*)::int from public.notifications where recipient_id = pg_temp.u(n) and type = t $$;

select is(private.mentioned_usernames('Hej @MN_2, (@mn_3)! @mn_2 @nie_ma_takiej'), '{mn_2,mn_3}'::text[], 'existing users, any case, once each');
select is(private.mentioned_usernames('a@mn_2.pl https://x.pl/@mn_2 tiktok.com/@mn_2 https://x.pl?u=@mn_2 @@mn_2 @mn_2x'), '{}'::text[], 'emails, links and longer names are not mentions');
select is(cardinality(private.mentioned_usernames((select string_agg('@mn_' || n, ' ') from generate_series(1, 20) n))), 10, 'at most 10 per text');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', pg_temp.u(1))::text, true);
select throws_ok($$ insert into public.posts (author_id, category, body, mentions) values (pg_temp.u(1), 'discussion', 'x', '{mn_2}') $$, '42501', null, 'mentions cannot be forged on posts');
select throws_ok($$ select private.notify_mentions('{mn_2}', pg_temp.u(1), null, null, null, null, null) $$, '42501', null, 'helper is not callable');

insert into public.posts (author_id, category, body) values (pg_temp.u(1), 'discussion', 'Szkic dla @mn_2 i @mn_1');
select is(pg_temp.cnt(2), 0, 'draft is silent');
update public.posts set published_at = now() where author_id = pg_temp.u(1);
select is(pg_temp.cnt(2), 1, 'publishing notifies');
select is(pg_temp.cnt(1), 0, 'no notification for mentioning yourself');
update public.posts set body = 'Zmiana: @mn_2 oraz @mn_3' where author_id = pg_temp.u(1);
select is(pg_temp.cnt(2), 1, 'edit does not repeat');
select is(pg_temp.cnt(3), 1, 'edit notifies the added person');
update public.posts set body = 'bez' where author_id = pg_temp.u(1);
update public.posts set body = '@mn_2' where author_id = pg_temp.u(1);
select is(pg_temp.cnt(2), 1, 'removing and adding again does not repeat');
select throws_ok($$ update public.posts set mentions = '{mn_3}' $$, '42501', null, 'mentions cannot be edited directly');

-- Komentarz osoby 2 pod postem osoby 1: autor posta dostaje jedno powiadomienie, a nie dwa.
select set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub', pg_temp.u(2))::text, true);
insert into public.comments (post_id, author_id, body) select id, pg_temp.u(2), 'Dzięki @mn_1, zobacz @mn_4' from public.posts where author_id = pg_temp.u(1);
select is(pg_temp.cnt(1, 'comment') + pg_temp.cnt(1), 1, 'post author is not notified twice');
select is(pg_temp.cnt(4), 1, 'comment mention notifies');
select is((select mentions from public.comments where author_id = pg_temp.u(2)), '{mn_1,mn_4}'::text[], 'names stored for links');
reset role;

select is((select public.push_payload(id) ->> 'type' from public.notifications where recipient_id = pg_temp.u(4)), 'mentionComment', 'push type for a comment');
select is((select public.push_payload(id) - 'subscriptions' from public.notifications where recipient_id = pg_temp.u(3)),
          (select jsonb_build_object('type', 'mention', 'actor', 'mn_1', 'snippet', '@mn_2', 'path', '/community/post/' || id) from public.posts where author_id = pg_temp.u(1)), 'push payload for a post');

-- Build: komentarz z oznaczeniem prowadzi do buildu.
insert into public.builds (author_id, name, category, published_at) values (pg_temp.u(1), 'mn', 'whoop', now());
insert into public.comments (build_id, author_id, body) select id, pg_temp.u(2), '@mn_5' from public.builds where author_id = pg_temp.u(1);
select ok((select public.push_payload(id) ->> 'path' like '/builds/%' from public.notifications where recipient_id = pg_temp.u(5)), 'build comment opens the build');

-- Limit na godzinę: treść się publikuje, powiadomienia ustają.
select lives_ok($$ insert into public.posts (author_id, category, body, published_at)
  select pg_temp.u(1), 'discussion', (select string_agg('@mn_' || n, ' ') from generate_series(6 + g * 10, 15 + g * 10) n), now() from generate_series(0, 3) g $$, 'posts are not blocked');
select is((select count(*)::int from public.notifications where actor_id = pg_temp.u(1) and type = 'mention'), 30, 'at most 30 mentions per hour');

-- Zmiana nicku i usunięcie konta.
update public.profiles set username = 'mn_nowy' where id = pg_temp.u(4);
select is((select mentions from public.comments where post_id is not null and author_id = pg_temp.u(2)), '{mn_1}'::text[], 'rename unlinks the old nick');
select is((select edited_at from public.comments where post_id is not null and author_id = pg_temp.u(2)), null, 'without marking the comment as edited');
select lives_ok($$ delete from auth.users where id = pg_temp.u(2) $$, 'mentioned user can delete the account');
select is((select mentions from public.posts where body = '@mn_2'), '{}'::text[], 'deleted account is unlinked');
select * from finish();
rollback;
