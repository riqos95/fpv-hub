-- Testy uprawnień Etapu 7: usuwanie treści przez moderację, czyszczenie profilu,
-- aktualności (news_items), przegląd panelu, pliki storage dla staff z MFA.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------------------------------------------------------------- dane testowe
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a4', 'a-owner@test.local', '{"username":"a_owner"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b4', 'a-mod@test.local', '{"username":"a_mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c4', 'a-alice@test.local', '{"username":"a_alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d4', 'a-bob@test.local', '{"username":"a_bob"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e4', 'a-mod2@test.local', '{"username":"a_mod2"}', 'authenticated', 'authenticated');

do $$ begin
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  insert into public.user_roles (user_id, role) values
    ('00000000-0000-0000-0000-0000000000a4', 'owner'),
    ('00000000-0000-0000-0000-0000000000b4', 'moderator'),
    ('00000000-0000-0000-0000-0000000000e4', 'moderator');
  perform set_config('fpv.allow_owner_change', '', true);

  update public.profiles set bio = 'Obraźliwy opis', display_name = 'Zła nazwa', avatar_path = '00000000-0000-0000-0000-0000000000c4/a.webp'
    where id = '00000000-0000-0000-0000-0000000000c4';

  -- Post alice ze zdjęciem (szkic -> media -> publikacja), post ownera, komentarz bob.
  insert into public.posts (id, author_id, category, body, published_at) values
    ('11000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c4', 'flight', 'Post do usunięcia', null),
    ('11000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a4', 'news', 'Post ownera', now()),
    ('11000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000c4', 'flight', 'Drugi post', now());
  insert into storage.objects (bucket_id, name, owner_id) values
    ('post-media', '00000000-0000-0000-0000-0000000000c4/11000000-0000-0000-0000-000000000001/x.webp', '00000000-0000-0000-0000-0000000000c4'),
    ('avatars', '00000000-0000-0000-0000-0000000000c4/a.webp', '00000000-0000-0000-0000-0000000000c4');
  insert into public.post_media (post_id, kind, path) values
    ('11000000-0000-0000-0000-000000000001', 'image', '00000000-0000-0000-0000-0000000000c4/11000000-0000-0000-0000-000000000001/x.webp');
  update public.posts set published_at = now() where id = '11000000-0000-0000-0000-000000000001';
  insert into public.comments (id, post_id, author_id, body) values
    ('12000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000d4', 'Spamowy komentarz');
end $$;

-- ---------------------------------------------------------------- mod_delete_content: kto może
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select public.mod_delete_content('post', '11000000-0000-0000-0000-000000000003', 'spam spam') $$, '42501', null, 'anon cannot call mod_delete_content');
select throws_ok($$ select public.admin_overview() $$, '42501', null, 'anon cannot call admin_overview');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated","aal":"aal2"}';
select throws_ok($$ select public.mod_delete_content('post', '11000000-0000-0000-0000-000000000003', 'spam spam') $$, '42501', null, 'regular user cannot delete others content via RPC');
select throws_ok($$ select public.mod_reset_profile('00000000-0000-0000-0000-0000000000c4', 'zły opis') $$, '42501', null, 'regular user cannot reset profiles');
select throws_ok($$ select public.admin_overview() $$, '42501', null, 'regular user cannot read admin overview');
select is((select count(*) from storage.objects where bucket_id = 'post-media' and name like '00000000-0000-0000-0000-0000000000c4/%'), 0::bigint, 'regular user cannot access files of others (storage RLS)');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated","aal":"aal1"}';
select throws_ok($$ select public.mod_delete_content('post', '11000000-0000-0000-0000-000000000003', 'spam spam') $$, '42501', null, 'moderator without MFA cannot delete content');
select throws_ok($$ select public.admin_overview() $$, '42501', null, 'moderator without MFA cannot read overview');
select is((select count(*) from storage.objects where bucket_id = 'post-media' and name like '00000000-0000-0000-0000-0000000000c4/%'), 0::bigint, 'moderator without MFA cannot access files of others');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated","aal":"aal2"}';
select ok((public.admin_overview() ->> 'users')::int >= 5, 'moderator with MFA reads admin overview');
select throws_ok($$ select public.mod_delete_content('post', '11000000-0000-0000-0000-000000000002', 'nie podoba mi się') $$, '42501', null, 'moderator cannot delete owner content');
select throws_ok($$ select public.mod_delete_content('post', '11000000-0000-0000-0000-000000000001', 'x') $$, '22023', null, 'reason is required (min 3 chars)');
select throws_ok($$ select public.mod_delete_content('profile', '11000000-0000-0000-0000-000000000001', 'spam spam') $$, '22023', null, 'invalid content type rejected');
select throws_ok($$ select public.mod_delete_content('post', '19999999-0000-0000-0000-000000000001', 'spam spam') $$, '22023', null, 'missing content rejected');
select is(public.mod_delete_content('post', '11000000-0000-0000-0000-000000000001', 'Spam i reklama'),
  '{"bucket":"post-media","paths":["00000000-0000-0000-0000-0000000000c4/11000000-0000-0000-0000-000000000001/x.webp"]}'::jsonb,
  'moderator with MFA deletes a post and receives its file paths');
select is((select count(*) from storage.objects where bucket_id = 'post-media' and name like '00000000-0000-0000-0000-0000000000c4/11000000-0000-0000-0000-000000000001/%'), 1::bigint, 'moderator with MFA can access files of removed content (to delete them via Storage API)');
select lives_ok($$ select public.mod_delete_content('comment', '12000000-0000-0000-0000-000000000001', 'Spamowy komentarz') $$, 'moderator deletes a comment');
select throws_ok($$ select public.mod_reset_profile('00000000-0000-0000-0000-0000000000a4', 'zły opis') $$, '42501', null, 'moderator cannot reset owner profile');
select throws_ok($$ select public.mod_reset_profile('00000000-0000-0000-0000-0000000000e4', 'zły opis') $$, '42501', null, 'moderator cannot reset another moderator profile');
select throws_ok($$ select public.mod_reset_profile('00000000-0000-0000-0000-0000000000b4', 'zły opis') $$, '42501', null, 'moderator cannot reset own profile via moderation');
select is(public.mod_reset_profile('00000000-0000-0000-0000-0000000000c4', 'Obraźliwy opis profilu'),
  '{"bucket":"avatars","paths":["00000000-0000-0000-0000-0000000000c4/a.webp"]}'::jsonb, 'moderator resets a user profile');
select is((select count(*) from storage.objects where bucket_id = 'avatars' and name = '00000000-0000-0000-0000-0000000000c4/a.webp'), 1::bigint, 'moderator with MFA can access the old avatar');
reset role;

select ok(exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
  and policyname = 'content media: staff with MFA deletes' and cmd = 'DELETE' and qual like '%is_staff_mfa%'),
  'storage delete policy for staff requires MFA');
select ok(not exists (select 1 from public.posts where id = '11000000-0000-0000-0000-000000000001'), 'post is deleted');
select ok(not exists (select 1 from public.post_media where post_id = '11000000-0000-0000-0000-000000000001'), 'post media rows are deleted');
select ok(not exists (select 1 from public.comments where id = '12000000-0000-0000-0000-000000000001'), 'comment is deleted');
select is((select comment_count from public.posts where id = '11000000-0000-0000-0000-000000000003'), 0, 'comment counter updated after delete');
select ok(exists (select 1 from public.posts where id = '11000000-0000-0000-0000-000000000002'), 'owner post still exists');
select is((select row(display_name, bio, avatar_path)::text from public.profiles where id = '00000000-0000-0000-0000-0000000000c4'), '(,,)', 'profile fields cleared');
select ok(exists (select 1 from public.admin_audit_log where action = 'post.delete' and target_id = '11000000-0000-0000-0000-000000000001'
  and old_data ->> 'body' = 'Post do usunięcia' and new_data ->> 'reason' = 'Spam i reklama' and actor_id = '00000000-0000-0000-0000-0000000000b4'),
  'post deletion audited with a copy of the row and reason');
select ok(exists (select 1 from public.admin_audit_log where action = 'comment.delete' and target_id = '12000000-0000-0000-0000-000000000001'), 'comment deletion audited');
select ok(exists (select 1 from public.admin_audit_log where action = 'profile.reset' and old_data ->> 'bio' = 'Obraźliwy opis'), 'profile reset audited');
select is((select count(*)::int from public.notifications where recipient_id = '00000000-0000-0000-0000-0000000000c4' and type = 'removed'), 2, 'alice notified about removed post and profile');
select is((select count(*)::int from public.notifications where recipient_id = '00000000-0000-0000-0000-0000000000d4' and type = 'removed' and detail = 'comment'), 1, 'bob notified about removed comment');

-- Owner z MFA usuwa treść moderatora; nie może resetować własnego profilu.
insert into public.posts (id, author_id, category, body, published_at) values
  ('11000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000b4', 'flight', 'Post moderatora', now());
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated","aal":"aal2"}';
select lives_ok($$ select public.mod_delete_content('post', '11000000-0000-0000-0000-000000000004', 'Test ownera') $$, 'owner with MFA deletes moderator content');
select throws_ok($$ select public.mod_reset_profile('00000000-0000-0000-0000-0000000000a4', 'zły opis') $$, '42501', null, 'owner cannot reset own profile via moderation');
select lives_ok($$ select public.mod_reset_profile('00000000-0000-0000-0000-0000000000e4', 'Opis do poprawy') $$, 'owner resets moderator profile');
reset role;

-- ---------------------------------------------------------------- powiadomienia: typ removed
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated","aal":"aal2"}';
select throws_ok($$ insert into public.notifications (recipient_id, type, detail) values ('00000000-0000-0000-0000-0000000000c4', 'removed', 'post') $$, '42501', null, 'users cannot create notifications');
reset role;

-- ---------------------------------------------------------------- news_items
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ insert into public.news_items (title, body, published_at) values ('Hack', 'treść', now()) $$, '42501', null, 'anon cannot add news');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated","aal":"aal2"}';
select throws_ok($$ insert into public.news_items (title, body, published_at) values ('Hack', 'treść', now()) $$, '42501', null, 'regular user cannot add news');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.news_items (title, body, published_at) values ('Bez MFA', 'treść', now()) $$, '42501', null, 'moderator without MFA cannot add news');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated","aal":"aal2"}';
select lives_ok($$ insert into public.news_items (id, title, body, published_at) values ('13000000-0000-0000-0000-000000000001', 'Nowy wpis', 'Treść aktualności', now()) $$, 'moderator with MFA adds published news');
select lives_ok($$ insert into public.news_items (id, title, body) values ('13000000-0000-0000-0000-000000000002', 'Szkic wpisu', 'Treść szkicu') $$, 'moderator with MFA adds a draft');
select throws_ok($$ insert into public.news_items (title, body, link_url) values ('Zły link', 'treść', 'javascript:alert(1)') $$, '23514', null, 'news link must be https');
select throws_ok($$ insert into public.news_items (title, body, author_id) values ('Podszywka', 'treść', '00000000-0000-0000-0000-0000000000a4') $$, '42501', null, 'cannot set another author');
reset role;

insert into public.news_items (id, author_id, title, body, published_at) values
  ('13000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a4', 'Wpis ownera', 'Treść ownera', now());

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated","aal":"aal2"}';
update public.news_items set title = 'Zmieniony' where id = '13000000-0000-0000-0000-000000000003';
delete from public.news_items where id = '13000000-0000-0000-0000-000000000003';
update public.news_items set title = 'Poprawiony wpis' where id = '13000000-0000-0000-0000-000000000001';
select is((select title from public.news_items where id = '13000000-0000-0000-0000-000000000003'), 'Wpis ownera', 'moderator cannot edit or delete owner news');
select is((select title from public.news_items where id = '13000000-0000-0000-0000-000000000001'), 'Poprawiony wpis', 'moderator edits own news');
reset role;

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.news_items where id::text like '13000000-%'), 2, 'anon sees only published news');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated","aal":"aal2"}';
delete from public.news_items where id = '13000000-0000-0000-0000-000000000001';
select ok(not exists (select 1 from public.news_items where id = '13000000-0000-0000-0000-000000000001'), 'owner deletes moderator news');
reset role;
select ok(exists (select 1 from public.admin_audit_log where target_table = 'news_items' and action = 'news_items.insert'), 'news changes audited');

select * from finish();
rollback;
