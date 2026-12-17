-- Testy uprawnień Etapu 4: katalog komponentów (tylko owner z MFA), opinie, buildy,
-- części i szacowany koszt, zdjęcia, oceny, komentarze pod buildami, zapisane, zgłoszenia,
-- kopiowanie, moderacja, limity.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------------------------------------------------------------- dane testowe
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a2', 'b-owner@test.local', '{"username":"b_owner"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b2', 'b-mod@test.local', '{"username":"b_mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c2', 'b-alice@test.local', '{"username":"b_alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d2', 'b-bob@test.local', '{"username":"b_bob"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e2', 'b-carol@test.local', '{"username":"b_carol"}', 'authenticated', 'authenticated');

do $$ begin
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  insert into public.user_roles (user_id, role) values
    ('00000000-0000-0000-0000-0000000000a2', 'owner'),
    ('00000000-0000-0000-0000-0000000000b2', 'moderator');
  perform set_config('fpv.allow_owner_change', '', true);
  insert into public.account_bans (user_id, reason) values ('00000000-0000-0000-0000-0000000000d2', 'spam test');
  -- Komponent w katalogu (jak po dodaniu w panelu) i post z komentarzem (do testu odpowiedzi między celami).
  insert into public.components (id, category_id, name, manufacturer, price_pln, is_demo, status) values
    ('20000000-0000-0000-0000-000000000001', (select id from public.component_categories where slug = 'motors'),
     'Testowy silnik 2207', 'Test', 100, true, 'approved');
  insert into public.posts (id, author_id, body, published_at) values
    ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e2', 'Post testowy', now());
  insert into public.comments (id, post_id, author_id, body) values
    ('20000000-0000-0000-0000-0000000000f2', '20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e2', 'Komentarz pod postem');
  -- Build ownera (do testu ochrony treści ownera przed moderatorem).
  insert into public.builds (id, author_id, name, category, published_at) values
    ('30000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', 'Build ownera', '5inch', now());
end $$;

-- ---------------------------------------------------------------- anon: katalog publiczny
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select ok((select count(*) from public.component_categories) >= 15, 'anon reads component categories');
select is((select count(*)::int from public.components where id = '20000000-0000-0000-0000-000000000001'), 1, 'anon reads components');
select throws_ok($$ insert into public.components (category_id, name, manufacturer) values ((select id from public.component_categories limit 1), 'x', 'y') $$, '42501', null, 'anon cannot add components');
select throws_ok($$ select public.copy_build('30000000-0000-0000-0000-0000000000a2') $$, '42501', null, 'anon cannot copy builds');
reset role;

-- ---------------------------------------------------------------- katalog: tylko owner z MFA
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated","aal":"aal2"}';
select throws_ok($$ insert into public.components (category_id, name, manufacturer) values ((select id from public.component_categories where slug = 'frames'), 'Rama', 'X') $$, '42501', null, 'user cannot add components');
update public.components set price_pln = 1 where id = '20000000-0000-0000-0000-000000000001';
update public.component_categories set name_pl = 'Zmienione' where slug = 'frames';
select is((select name_pl from public.component_categories where slug = 'frames'), 'Ramy', 'user cannot rename categories');
select throws_ok($$ insert into public.component_categories (slug, name_pl, name_en) values ('hack', 'Hack', 'Hack') $$, '42501', null, 'user cannot add categories');
select throws_ok($$ insert into public.affiliate_links (component_id, store_name, url) values ('20000000-0000-0000-0000-000000000001', 'Sklep', 'https://example.com') $$, '42501', null, 'user cannot add affiliate links');
reset role;
select is((select price_pln from public.components where id = '20000000-0000-0000-0000-000000000001'), 100.00::numeric, 'user cannot change component price');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated","aal":"aal2"}';
select throws_ok($$ insert into public.components (category_id, name, manufacturer) values ((select id from public.component_categories where slug = 'frames'), 'Rama', 'X') $$, '42501', null, 'moderator cannot edit the catalog');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.components (category_id, name, manufacturer) values ((select id from public.component_categories where slug = 'frames'), 'Rama', 'X') $$, '42501', null, 'owner without MFA cannot edit the catalog');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated","aal":"aal2"}';
select lives_ok($$ insert into public.components (id, category_id, name, manufacturer, specs, price_pln) values ('20000000-0000-0000-0000-000000000002', (select id from public.component_categories where slug = 'frames'), 'Testowa rama 5"', 'Test', '{"wheelbase_mm":225}', 150) $$, 'owner with MFA adds a component');
select lives_ok($$ insert into public.component_categories (slug, name_pl, name_en) values ('test-cat', 'Testowa', 'Test') $$, 'owner with MFA adds a category (no code change needed)');
select throws_ok($$ update public.components set rating_avg = 5 where id = '20000000-0000-0000-0000-000000000002' $$, '42501', null, 'even owner cannot set rating aggregates');
select lives_ok($$ insert into public.affiliate_links (component_id, store_name, url) values ('20000000-0000-0000-0000-000000000002', 'Sklep', 'https://example.com/p') $$, 'owner adds (inactive) affiliate link');
reset role;
select ok(exists (select 1 from public.admin_audit_log where action = 'components.insert' and target_id = '20000000-0000-0000-0000-000000000002'), 'catalog change is audited');

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.affiliate_links), 0, 'inactive affiliate links are not public');
reset role;

-- ---------------------------------------------------------------- opinie o komponentach
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated","aal":"aal1"}';
select lives_ok($$ insert into public.component_reviews (id, component_id, rating, body) values ('40000000-0000-0000-0000-0000000000c2', '20000000-0000-0000-0000-000000000001', 5, 'Świetne') $$, 'user reviews a component');
select throws_ok($$ insert into public.component_reviews (component_id, rating) values ('20000000-0000-0000-0000-000000000001', 4) $$, '23505', null, 'one review per component');
select throws_ok($$ insert into public.component_reviews (component_id, rating) values ('20000000-0000-0000-0000-000000000002', 6) $$, '23514', null, 'rating must be 1-5');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated","aal":"aal1"}';
select lives_ok($$ insert into public.component_reviews (id, component_id, rating) values ('40000000-0000-0000-0000-0000000000e2', '20000000-0000-0000-0000-000000000001', 3) $$, 'second user reviews');
update public.component_reviews set rating = 1 where id = '40000000-0000-0000-0000-0000000000c2';
reset role;
select is((select rating from public.component_reviews where id = '40000000-0000-0000-0000-0000000000c2'), 5::smallint, 'user cannot edit someone else''s review');
select is((select rating_avg from public.components where id = '20000000-0000-0000-0000-000000000001'), 4.00::numeric, 'component rating average');
select is((select review_count from public.components where id = '20000000-0000-0000-0000-000000000001'), 2, 'component review count');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.component_reviews (component_id, rating) values ('20000000-0000-0000-0000-000000000002', 4) $$, '42501', null, 'banned user cannot review');
select throws_ok($$ insert into public.builds (name, category) values ('Zbanowany', '5inch') $$, '42501', null, 'banned user cannot create builds');
reset role;

-- ---------------------------------------------------------------- buildy: autor
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated","aal":"aal1"}';
select lives_ok($$ insert into public.builds (id, name, category, video_system, weight_g) values ('30000000-0000-0000-0000-0000000000c2', 'Mój 5 cali', '5inch', 'analog', 650) $$, 'user creates a draft build');
select lives_ok($$ insert into public.builds (id, name, category) values ('30000000-0000-0000-0000-0000000000c3', 'Szkic 2', '3inch') $$, 'user creates second draft');
select throws_ok($$ insert into public.builds (name, category) values ('Zły', '12inch') $$, '23514', null, 'build category is validated');
select throws_ok($$ insert into public.builds (name, category, is_demo) values ('Demo', '5inch', true) $$, '42501', null, 'user cannot mark builds as demo');
select throws_ok($$ insert into public.builds (name, category, author_id) values ('Cudzy', '5inch', '00000000-0000-0000-0000-0000000000e2') $$, '42501', null, 'user cannot create builds for others');
select lives_ok($$ insert into public.build_components (build_id, slot, component_id, quantity, position) values ('30000000-0000-0000-0000-0000000000c2', 'motors', '20000000-0000-0000-0000-000000000001', 4, 0) $$, 'author adds catalog part');
select lives_ok($$ insert into public.build_components (build_id, slot, custom_name, price_pln, position) values ('30000000-0000-0000-0000-0000000000c2', 'frame', 'Własna rama', 50, 1) $$, 'author adds custom part');
select throws_ok($$ insert into public.build_components (build_id, slot) values ('30000000-0000-0000-0000-0000000000c2', 'vtx') $$, '23514', null, 'part needs a component or a name');
select is((select est_cost_pln from public.builds where id = '30000000-0000-0000-0000-0000000000c2'), 450.00::numeric, 'estimated cost = catalog price x qty + custom price');
select throws_ok($$ update public.builds set est_cost_pln = 1 where id = '30000000-0000-0000-0000-0000000000c2' $$, '42501', null, 'author cannot set estimated cost');
select throws_ok($$ update public.builds set rating_avg = 5 where id = '30000000-0000-0000-0000-0000000000c2' $$, '42501', null, 'author cannot set rating');
select lives_ok($$ update public.builds set published_at = now() where id = '30000000-0000-0000-0000-0000000000c2' $$, 'author publishes build');
-- Zdjęcia: plik w folderze własnego buildu.
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('build-media', '00000000-0000-0000-0000-0000000000c2/30000000-0000-0000-0000-0000000000c2/a.webp', '00000000-0000-0000-0000-0000000000c2') $$, 'upload to own build folder');
select lives_ok($$ insert into public.build_media (build_id, path) values ('30000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2/30000000-0000-0000-0000-0000000000c2/a.webp') $$, 'author attaches image to own build');
select throws_ok($$ insert into public.build_media (build_id, path, position) values ('30000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2/30000000-0000-0000-0000-0000000000c2/missing.webp', 1) $$, '22023', 'media file not found', 'build image must exist in storage');
select throws_ok($$ insert into public.build_media (build_id, path, position) values ('30000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2/30000000-0000-0000-0000-0000000000c2/a.png', 1) $$, '22023', null, 'build image must be webp or jpg');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('build-media', '00000000-0000-0000-0000-0000000000c2/30000000-0000-0000-0000-0000000000a2/x.webp') $$, '42501', null, 'cannot upload into a folder of someone else''s build');
reset role;

-- ---------------------------------------------------------------- inni użytkownicy
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.builds where id = '30000000-0000-0000-0000-0000000000c2'), 1, 'anon sees published build');
select is((select count(*)::int from public.builds where id = '30000000-0000-0000-0000-0000000000c3'), 0, 'anon does not see drafts');
select is((select count(*)::int from public.build_components where build_id = '30000000-0000-0000-0000-0000000000c2'), 2, 'anon sees parts of published build');
select is((select count(*)::int from public.build_components where build_id = '30000000-0000-0000-0000-0000000000c3'), 0, 'draft parts are private');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.build_components (build_id, slot, custom_name) values ('30000000-0000-0000-0000-0000000000c2', 'vtx', 'Wstawka') $$, '42501', null, 'cannot add parts to someone else''s build');
update public.builds set name = 'Przejęty' where id = '30000000-0000-0000-0000-0000000000c2';
delete from public.builds where id = '30000000-0000-0000-0000-0000000000c2';
select is((select name from public.builds where id = '30000000-0000-0000-0000-0000000000c2'), 'Mój 5 cali', 'cannot edit or delete someone else''s build');
select lives_ok($$ insert into public.build_ratings (build_id, rating) values ('30000000-0000-0000-0000-0000000000c2', 4) $$, 'user rates a published build');
select throws_ok($$ insert into public.build_ratings (build_id, rating) values ('30000000-0000-0000-0000-0000000000c3', 4) $$, '42501', null, 'cannot rate a draft');
select is((select count(*)::int from public.build_ratings), 1, 'user sees only own ratings');
select lives_ok($$ insert into public.comments (id, build_id, body) values ('50000000-0000-0000-0000-0000000000e2', '30000000-0000-0000-0000-0000000000c2', 'Fajny build') $$, 'user comments on a build');
select throws_ok($$ insert into public.comments (build_id, post_id, body) values ('30000000-0000-0000-0000-0000000000c2', '20000000-0000-0000-0000-0000000000f1', 'Dwa cele') $$, '23514', null, 'comment has exactly one target');
select throws_ok($$ insert into public.comments (build_id, body) values ('30000000-0000-0000-0000-0000000000c3', 'Szkic') $$, '42501', null, 'cannot comment on a draft build');
select throws_ok($$ insert into public.comments (build_id, parent_id, body) values ('30000000-0000-0000-0000-0000000000c2', '20000000-0000-0000-0000-0000000000f2', 'Zła odpowiedź') $$, '22023', null, 'reply must belong to the same build');
select lives_ok($$ insert into public.bookmarks (build_id) values ('30000000-0000-0000-0000-0000000000c2') $$, 'user saves a build');
select lives_ok($$ insert into public.bookmarks (component_id) values ('20000000-0000-0000-0000-000000000001') $$, 'user saves a component');
select throws_ok($$ insert into public.bookmarks (build_id) values ('30000000-0000-0000-0000-0000000000c2') $$, '23505', null, 'build saved once');
select throws_ok($$ insert into public.bookmarks (build_id, component_id) values ('30000000-0000-0000-0000-0000000000c2', '20000000-0000-0000-0000-000000000001') $$, '23514', null, 'bookmark has exactly one target');
select lives_ok($$ insert into public.reports (target_type, build_id, reason) values ('build', '30000000-0000-0000-0000-0000000000c2', 'spam') $$, 'user reports a build');
select lives_ok($$ insert into public.reports (target_type, review_id, reason) values ('review', '40000000-0000-0000-0000-0000000000c2', 'abuse') $$, 'user reports a review');
select throws_ok($$ insert into public.reports (target_type, review_id, reason) values ('review', '40000000-0000-0000-0000-0000000000e2', 'abuse') $$, '42501', null, 'cannot report own review');
select throws_ok($$ insert into public.reports (target_type, build_id, post_id, reason) values ('build', '30000000-0000-0000-0000-0000000000c2', '20000000-0000-0000-0000-0000000000f1', 'spam') $$, '42501', null, 'report has exactly one target');
select throws_ok($$ select public.copy_build('30000000-0000-0000-0000-0000000000c3') $$, '22023', 'build not found', 'cannot copy someone else''s draft');
select lives_ok($$ select public.copy_build('30000000-0000-0000-0000-0000000000c2') $$, 'user copies a published build');
select is((select count(*)::int from public.builds where author_id = '00000000-0000-0000-0000-0000000000e2' and copied_from = '30000000-0000-0000-0000-0000000000c2' and published_at is null), 1, 'copy is a private draft of the copier');
select is((select count(*)::int from public.build_components bc join public.builds b on b.id = bc.build_id where b.author_id = '00000000-0000-0000-0000-0000000000e2'), 2, 'copy has the same parts');
reset role;
select is((select copy_count from public.builds where id = '30000000-0000-0000-0000-0000000000c2'), 1, 'source copy counter');
select is((select est_cost_pln from public.builds where author_id = '00000000-0000-0000-0000-0000000000e2'), 450.00::numeric, 'copy has the same estimated cost');
select is((select rating_avg from public.builds where id = '30000000-0000-0000-0000-0000000000c2'), 4.00::numeric, 'build rating average');
select is((select comment_count from public.builds where id = '30000000-0000-0000-0000-0000000000c2'), 1, 'build comment counter');
select ok(exists (select 1 from public.notifications where recipient_id = '00000000-0000-0000-0000-0000000000c2' and type = 'rating' and build_id = '30000000-0000-0000-0000-0000000000c2'), 'author notified about rating');
select ok(exists (select 1 from public.notifications where recipient_id = '00000000-0000-0000-0000-0000000000c2' and type = 'comment' and build_id = '30000000-0000-0000-0000-0000000000c2'), 'author notified about build comment');

-- ---------------------------------------------------------------- autor: odpowiedź, własna ocena, zmiana ceny w katalogu
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.build_ratings (build_id, rating) values ('30000000-0000-0000-0000-0000000000c2', 5) $$, '42501', null, 'cannot rate own build');
select lives_ok($$ insert into public.comments (build_id, parent_id, body) values ('30000000-0000-0000-0000-0000000000c2', '50000000-0000-0000-0000-0000000000e2', 'Dzięki!') $$, 'author replies under build');
select throws_ok($$ insert into public.reports (target_type, build_id, reason) values ('build', '30000000-0000-0000-0000-0000000000c2', 'spam') $$, '42501', null, 'cannot report own build');
reset role;
select ok(exists (select 1 from public.notifications where recipient_id = '00000000-0000-0000-0000-0000000000e2' and type = 'reply' and build_id = '30000000-0000-0000-0000-0000000000c2'), 'commenter notified about reply');
do $$ begin update public.components set price_pln = 120 where id = '20000000-0000-0000-0000-000000000001'; end $$;
select is((select est_cost_pln from public.builds where id = '30000000-0000-0000-0000-0000000000c2'), 530.00::numeric, 'catalog price change updates build estimate');

-- ---------------------------------------------------------------- moderacja
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated","aal":"aal1"}';
select throws_ok($$ select public.mod_set_build_hidden('30000000-0000-0000-0000-0000000000c2', true, 'spam') $$, '42501', 'MFA (aal2) required', 'moderator without MFA cannot hide builds');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated","aal":"aal2"}';
select lives_ok($$ select public.mod_set_build_hidden('30000000-0000-0000-0000-0000000000c2', true, 'spam') $$, 'moderator (aal2) hides a build');
select throws_ok($$ select public.mod_set_build_hidden('30000000-0000-0000-0000-0000000000a2', true, 'x') $$, '42501', 'moderators cannot moderate owner content', 'moderator cannot hide owner build');
select lives_ok($$ select public.mod_set_review_hidden('40000000-0000-0000-0000-0000000000c2', true, 'abuse') $$, 'moderator hides a review');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated","aal":"aal1"}';
select throws_ok($$ select public.mod_set_build_hidden('30000000-0000-0000-0000-0000000000c2', false) $$, '42501', null, 'user cannot unhide');
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.builds where id = '30000000-0000-0000-0000-0000000000c2'), 0, 'hidden build not public');
select is((select count(*)::int from public.component_reviews where id = '40000000-0000-0000-0000-0000000000c2'), 0, 'hidden review not public');
reset role;
select is((select review_count from public.components where id = '20000000-0000-0000-0000-000000000001'), 1, 'hidden review leaves the average');
select ok(exists (select 1 from public.admin_audit_log where action = 'build.hide' and target_id = '30000000-0000-0000-0000-0000000000c2'), 'build hide audited');
select ok(exists (select 1 from public.notifications where recipient_id = '00000000-0000-0000-0000-0000000000c2' and type = 'moderation' and build_id = '30000000-0000-0000-0000-0000000000c2'), 'author notified about moderation');

-- ---------------------------------------------------------------- limit tworzenia buildów (20 na dobę)
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated","aal":"aal1"}';
select throws_ok($$ do $x$ begin for i in 1..20 loop insert into public.builds (name, category) values ('Seria ' || i, '5inch'); end loop; end $x$ $$, 'P0429', 'rate_limited', 'build creation is rate limited');
-- Usunięcie buildu usuwa jego części.
select lives_ok($$ delete from public.builds where id = '30000000-0000-0000-0000-0000000000c3' $$, 'author deletes own build');
reset role;
select is((select count(*)::int from public.build_components where build_id = '30000000-0000-0000-0000-0000000000c3'), 0, 'parts deleted with build');

select * from finish();
rollback;
