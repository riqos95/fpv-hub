-- Testy uprawnień modułu Społeczność: posty, media, komentarze, reakcje, obserwowanie,
-- zapisane, zgłoszenia, powiadomienia, limity, moderacja.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------------------------------------------------------------- dane testowe
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'c-owner@test.local', '{"username":"c_owner"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'c-mod@test.local', '{"username":"c_mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c1', 'c-alice@test.local', '{"username":"c_alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d1', 'c-bob@test.local', '{"username":"c_bob"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e1', 'c-carol@test.local', '{"username":"c_carol"}', 'authenticated', 'authenticated');

do $$ begin
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  insert into public.user_roles (user_id, role) values
    ('00000000-0000-0000-0000-0000000000a1', 'owner'),
    ('00000000-0000-0000-0000-0000000000b1', 'moderator');
  perform set_config('fpv.allow_owner_change', '', true);
  insert into public.account_bans (user_id, reason) values ('00000000-0000-0000-0000-0000000000d1', 'spam test');
  -- Posty: opublikowany (alice), szkic (alice), opublikowany (owner).
  insert into public.posts (id, author_id, category, body, published_at) values
    ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'flight', 'Pierwszy lot', now()),
    ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', 'build', 'Szkic', null),
    ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'news', 'Post ownera', now());
  -- Plik w storage należący do alice (jak po wysłaniu przez API storage).
  insert into storage.objects (bucket_id, name, owner_id) values
    ('post-media', '00000000-0000-0000-0000-0000000000c1/10000000-0000-0000-0000-000000000002/a.webp', '00000000-0000-0000-0000-0000000000c1'),
    ('post-media', '00000000-0000-0000-0000-0000000000c1/10000000-0000-0000-0000-000000000002/c.jpg', '00000000-0000-0000-0000-0000000000c1'),
    ('post-media', '00000000-0000-0000-0000-0000000000c1/10000000-0000-0000-0000-000000000002/d.png', '00000000-0000-0000-0000-0000000000c1');
end $$;

-- ---------------------------------------------------------------- anon
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.posts where id in ('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003')), 2, 'anon reads published posts');
select is((select count(*)::int from public.posts where id = '10000000-0000-0000-0000-000000000002'), 0, 'anon does not see drafts');
select throws_ok($$ insert into public.posts (body) values ('anon post') $$, '42501', null, 'anon cannot post');
select throws_ok($$ select count(*) from public.bookmarks $$, '42501', null, 'anon cannot read bookmarks');
select throws_ok($$ select count(*) from public.notifications $$, '42501', null, 'anon cannot read notifications');
reset role;

-- ---------------------------------------------------------------- alice: własne posty
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal1"}';
select lives_ok($$ insert into public.posts (category, body, published_at) values ('question', 'Jakie śmigła do 5"?', now()) $$, 'user creates a post');
select is((select author_id from public.posts where body = 'Jakie śmigła do 5"?'), '00000000-0000-0000-0000-0000000000c1'::uuid, 'author defaults to current user');
select throws_ok($$ insert into public.posts (author_id, body, published_at) values ('00000000-0000-0000-0000-0000000000e1', 'podszywam się', now()) $$, '42501', null, 'user cannot post as someone else');
select throws_ok($$ insert into public.posts (body, comment_count) values ('licznik', 999) $$, '42501', null, 'user cannot set counters');
select throws_ok($$ insert into public.posts (body, hidden_at) values ('ukryty', now()) $$, '42501', null, 'user cannot set moderation fields');
select throws_ok($$ insert into public.posts (body, category) values ('zła kategoria', 'ads') $$, '23514', null, 'category is validated');
select throws_ok($$ insert into public.posts (body) values ('   ') $$, '23514', null, 'empty body rejected');
select is((select count(*)::int from public.posts where id = '10000000-0000-0000-0000-000000000002'), 1, 'author sees own draft');
select lives_ok($$ update public.posts set body = 'Pierwszy lot (edycja)' where id = '10000000-0000-0000-0000-000000000001' $$, 'author edits own post');
select isnt((select edited_at from public.posts where id = '10000000-0000-0000-0000-000000000001'), null, 'edit marks edited_at');
select throws_ok($$ update public.posts set reaction_count = 500 where id = '10000000-0000-0000-0000-000000000001' $$, '42501', null, 'author cannot change counters');
select throws_ok($$ update public.posts set hidden_at = null where id = '10000000-0000-0000-0000-000000000001' $$, '42501', null, 'author cannot change hidden_at');

-- Media: tylko do własnego szkicu, plik musi istnieć w storage.
select lives_ok($$ insert into public.post_media (post_id, kind, path) values ('10000000-0000-0000-0000-000000000002', 'image', '00000000-0000-0000-0000-0000000000c1/10000000-0000-0000-0000-000000000002/a.webp') $$, 'author attaches uploaded image to own draft');
select lives_ok($$ insert into public.post_media (post_id, kind, path, position) values ('10000000-0000-0000-0000-000000000002', 'image', '00000000-0000-0000-0000-0000000000c1/10000000-0000-0000-0000-000000000002/c.jpg', 1) $$, 'JPEG image allowed (iPhone Safari fallback)');
select throws_ok($$ insert into public.post_media (post_id, kind, path, position) values ('10000000-0000-0000-0000-000000000002', 'image', '00000000-0000-0000-0000-0000000000c1/10000000-0000-0000-0000-000000000002/d.png', 2) $$, '22023', 'images must be webp or jpg', 'PNG image refused');
select throws_ok($$ insert into public.post_media (post_id, kind, path) values ('10000000-0000-0000-0000-000000000002', 'image', '00000000-0000-0000-0000-0000000000c1/10000000-0000-0000-0000-000000000002/missing.webp') $$, '22023', 'media file not found', 'media requires an existing file');
select throws_ok($$ insert into public.post_media (post_id, kind, path) values ('10000000-0000-0000-0000-000000000002', 'image', '00000000-0000-0000-0000-0000000000e1/10000000-0000-0000-0000-000000000002/a.webp') $$, '22023', null, 'media path must be in author folder');
select throws_ok($$ insert into public.post_media (post_id, kind, path) values ('10000000-0000-0000-0000-000000000001', 'image', '00000000-0000-0000-0000-0000000000c1/10000000-0000-0000-0000-000000000001/a.webp') $$, '42501', null, 'media cannot be added to a published post');
select throws_ok($$ insert into public.post_media (post_id, kind, path) values ('10000000-0000-0000-0000-000000000003', 'image', '00000000-0000-0000-0000-0000000000a1/10000000-0000-0000-0000-000000000003/a.webp') $$, '42501', null, 'media cannot be added to someone else''s post');

-- Storage: wysyłka tylko do folderu własnego szkicu.
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('post-media', '00000000-0000-0000-0000-0000000000c1/10000000-0000-0000-0000-000000000002/b.webp', '00000000-0000-0000-0000-0000000000c1') $$, 'upload to own draft folder allowed');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('post-media', '00000000-0000-0000-0000-0000000000e1/10000000-0000-0000-0000-000000000002/x.webp') $$, '42501', null, 'upload to another user folder refused');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('post-media', '00000000-0000-0000-0000-0000000000c1/10000000-0000-0000-0000-000000000001/x.webp') $$, '42501', null, 'upload to a published post folder refused');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('post-media', '00000000-0000-0000-0000-0000000000c1/x.webp') $$, '42501', null, 'upload outside post folder refused');
reset role;

-- ---------------------------------------------------------------- carol: interakcje z cudzymi treściami
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.posts where id = '10000000-0000-0000-0000-000000000002'), 0, 'others do not see drafts');
update public.posts set body = 'zmienione przez carol' where id = '10000000-0000-0000-0000-000000000001';
select isnt((select body from public.posts where id = '10000000-0000-0000-0000-000000000001'), 'zmienione przez carol', 'user cannot edit someone else''s post');
delete from public.posts where id = '10000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.posts where id = '10000000-0000-0000-0000-000000000001'), 1, 'user cannot delete someone else''s post');

select lives_ok($$ insert into public.comments (id, post_id, body) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Super lot!') $$, 'user comments a published post');
select throws_ok($$ insert into public.comments (post_id, body) values ('10000000-0000-0000-0000-000000000002', 'na szkic') $$, '42501', null, 'cannot comment a draft');
select throws_ok($$ insert into public.comments (post_id, author_id, body) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'jako alice') $$, '42501', null, 'cannot comment as someone else');
select is((select comment_count from public.posts where id = '10000000-0000-0000-0000-000000000001'), 1, 'comment counter updated by trigger');

select lives_ok($$ insert into public.reactions (post_id, kind) values ('10000000-0000-0000-0000-000000000001', 'fire') $$, 'user reacts to a post');
select throws_ok($$ insert into public.reactions (post_id, kind) values ('10000000-0000-0000-0000-000000000001', 'like') $$, '23505', null, 'one reaction per user and post');
select lives_ok($$ update public.reactions set kind = 'like' where post_id = '10000000-0000-0000-0000-000000000001' $$, 'user changes own reaction');
select throws_ok($$ insert into public.reactions (user_id, post_id, kind) values ('00000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-000000000003', 'like') $$, '42501', null, 'cannot react as someone else');
select throws_ok($$ insert into public.reactions (post_id, comment_id, kind) values ('10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'like') $$, '23514', null, 'reaction targets exactly one item');
select is((select reaction_count from public.posts where id = '10000000-0000-0000-0000-000000000001'), 1, 'reaction counter updated by trigger');

select lives_ok($$ insert into public.follows (followee_id) values ('00000000-0000-0000-0000-0000000000c1') $$, 'user follows another user');
select throws_ok($$ insert into public.follows (followee_id) values ('00000000-0000-0000-0000-0000000000e1') $$, '23514', null, 'cannot follow yourself');
select throws_ok($$ insert into public.follows (follower_id, followee_id) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1') $$, '42501', null, 'cannot create follows for someone else');

select lives_ok($$ insert into public.bookmarks (post_id) values ('10000000-0000-0000-0000-000000000001') $$, 'user saves a post');
select throws_ok($$ insert into public.bookmarks (post_id) values ('10000000-0000-0000-0000-000000000002') $$, '42501', null, 'cannot save an invisible draft');

select lives_ok($$ insert into public.reports (target_type, post_id, reason, details) values ('post', '10000000-0000-0000-0000-000000000001', 'spam', 'reklama') $$, 'user reports a post');
select throws_ok($$ insert into public.reports (target_type, post_id, reason) values ('post', '10000000-0000-0000-0000-000000000001', 'spam') $$, '23505', null, 'duplicate open report refused');
select throws_ok($$ insert into public.reports (target_type, profile_id, reason) values ('profile', '00000000-0000-0000-0000-0000000000e1', 'abuse') $$, '42501', null, 'cannot report yourself');
select throws_ok($$ insert into public.reports (target_type, post_id, reason, status) values ('post', '10000000-0000-0000-0000-000000000003', 'spam', 'resolved') $$, '42501', null, 'reporter cannot set report status');
select throws_ok($$ update public.reports set status = 'dismissed' $$, '42501', null, 'reporter cannot update reports');
select throws_ok($$ insert into public.notifications (recipient_id, type) values ('00000000-0000-0000-0000-0000000000c1', 'follow') $$, '42501', null, 'user cannot create notifications');
reset role;

-- ---------------------------------------------------------------- alice: odpowiedzi i powiadomienia
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.notifications where type in ('comment', 'reaction', 'follow')), 3, 'author notified about comment, reaction and follow');
select is((select count(*)::int from public.bookmarks), 0, 'bookmarks of others are private');
select is((select count(*)::int from public.reports), 0, 'reports of others are private');
select lives_ok($$ insert into public.comments (id, post_id, parent_id, body) values ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Dzięki!') $$, 'author replies to a comment');
select lives_ok($$ insert into public.comments (id, post_id, parent_id, body) values ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', 'Odpowiedź na odpowiedź') $$, 'reply to a reply is allowed');
select is((select parent_id from public.comments where id = '20000000-0000-0000-0000-000000000003'), '20000000-0000-0000-0000-000000000001'::uuid, 'reply to a reply is attached to the root comment');
select throws_ok($$ insert into public.comments (post_id, parent_id, body) values ('10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'zły post') $$, '22023', null, 'reply must belong to the same post');
select lives_ok($$ update public.notifications set read_at = now() $$, 'recipient marks notifications read');
select throws_ok($$ update public.notifications set recipient_id = '00000000-0000-0000-0000-0000000000e1' $$, '42501', null, 'recipient cannot redirect notifications');
update public.comments set body = 'cenzura' where id = '20000000-0000-0000-0000-000000000001';
select is((select body from public.comments where id = '20000000-0000-0000-0000-000000000001'), 'Super lot!', 'post author cannot edit others'' comments');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.notifications where type = 'reply'), 2, 'comment author notified about each reply in their thread');
select is((select count(*)::int from public.notifications where recipient_id <> '00000000-0000-0000-0000-0000000000e1'), 0, 'user sees only own notifications');
reset role;

-- ---------------------------------------------------------------- zablokowany użytkownik
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.posts (body, published_at) values ('ban evasion', now()) $$, '42501', null, 'banned user cannot post');
select throws_ok($$ insert into public.comments (post_id, body) values ('10000000-0000-0000-0000-000000000001', 'ban evasion') $$, '42501', null, 'banned user cannot comment');
select throws_ok($$ insert into public.reactions (post_id, kind) values ('10000000-0000-0000-0000-000000000001', 'like') $$, '42501', null, 'banned user cannot react');
select throws_ok($$ insert into public.follows (followee_id) values ('00000000-0000-0000-0000-0000000000c1') $$, '42501', null, 'banned user cannot follow');
reset role;

-- ---------------------------------------------------------------- limit częstotliwości
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","aal":"aal1"}';
select throws_ok(
  $$ do $d$ begin for i in 1..11 loop insert into public.posts (body, published_at) values ('flood ' || i, now()); end loop; end $d$ $$,
  'P0429', 'rate_limited', 'more than 10 posts per hour is refused'
);
reset role;

-- ---------------------------------------------------------------- moderacja
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal2"}';
select throws_ok($$ select public.mod_set_post_hidden('10000000-0000-0000-0000-000000000001', true, 'x') $$, '42501', null, 'regular user cannot moderate');
select throws_ok($$ select public.mod_resolve_report((select id from public.reports limit 1), 'dismissed') $$, '42501', null, 'regular user cannot resolve reports');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated","aal":"aal1"}';
select throws_ok($$ select public.mod_set_post_hidden('10000000-0000-0000-0000-000000000001', true, 'spam') $$, '42501', 'MFA (aal2) required', 'moderator without MFA cannot moderate');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.reports), 1, 'moderator reads reports');
select lives_ok($$ select public.mod_set_post_hidden('10000000-0000-0000-0000-000000000001', true, 'spam') $$, 'moderator (aal2) hides a post');
select lives_ok($$ select public.mod_resolve_report((select id from public.reports limit 1), 'resolved', 'ukryto') $$, 'moderator resolves a report');
select throws_ok($$ select public.mod_set_post_hidden('10000000-0000-0000-0000-000000000003', true, 'x') $$, '42501', null, 'moderator cannot hide owner content');
select throws_ok($$ update public.posts set hidden_at = null where id = '10000000-0000-0000-0000-000000000001' $$, '42501', null, 'moderator cannot bypass RPC to edit posts');
reset role;

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.posts where id = '10000000-0000-0000-0000-000000000001'), 0, 'hidden post invisible to the public');
select is((select count(*)::int from public.comments where post_id = '10000000-0000-0000-0000-000000000001'), 0, 'comments of a hidden post invisible');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.posts where id = '10000000-0000-0000-0000-000000000001'), 1, 'author still sees own hidden post');
select is((select count(*)::int from public.notifications where type = 'moderation'), 1, 'author notified about moderation');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated","aal":"aal1"}';
select is((select status from public.reports limit 1), 'resolved', 'reporter sees the report outcome');
reset role;

select ok(exists (select 1 from public.admin_audit_log where action = 'post.hide' and target_id = '10000000-0000-0000-0000-000000000001'), 'moderation recorded in audit log');
select ok(exists (select 1 from public.admin_audit_log where action = 'report.resolved'), 'report handling recorded in audit log');

select * from finish();
rollback;
