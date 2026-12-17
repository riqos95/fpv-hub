-- Testy uprawnień Etapu 6: baza wiedzy (artykuły tylko dla staff z MFA, szkice niewidoczne),
-- miejscówki (dokładna lokalizacja tylko dla autora, publiczna pozycja zaokrąglona),
-- oceny prywatne, komentarze/zapisane/zgłoszenia dla nowych celów, zdjęcia, moderacja, limity.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------------------------------------------------------------- dane testowe
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a3', 'k-owner@test.local', '{"username":"k_owner"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b3', 'k-mod@test.local', '{"username":"k_mod"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c3', 'k-alice@test.local', '{"username":"k_alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d3', 'k-bob@test.local', '{"username":"k_bob"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e3', 'k-carol@test.local', '{"username":"k_carol"}', 'authenticated', 'authenticated');

do $$ begin
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  insert into public.user_roles (user_id, role) values
    ('00000000-0000-0000-0000-0000000000a3', 'owner'),
    ('00000000-0000-0000-0000-0000000000b3', 'moderator');
  perform set_config('fpv.allow_owner_change', '', true);
  insert into public.account_bans (user_id, reason) values ('00000000-0000-0000-0000-0000000000d3', 'spam test');
  -- Miejscówka ownera (do testu ochrony treści ownera przed moderatorem).
  insert into public.spots (id, author_id, name, terrain) values
    ('60000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a3', 'Łąka ownera', 'field');
end $$;

-- ---------------------------------------------------------------- kategorie
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select ok((select count(*) from public.article_categories where slug in
  ('basics','betaflight','expresslrs','analog','dji','walksnail','hdzero','lipo','long-range','freestyle','building','troubleshooting','safety','regulations')) = 14,
  'anon reads all 14 knowledge categories');
select throws_ok($$ insert into public.article_categories (slug, name_pl, name_en) values ('hack', 'Hack', 'Hack') $$, '42501', null, 'anon cannot add categories');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal2"}';
select throws_ok($$ insert into public.article_categories (slug, name_pl, name_en) values ('hack', 'Hack', 'Hack') $$, '42501', null, 'moderator cannot add categories');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated","aal":"aal2"}';
select lives_ok($$ insert into public.article_categories (slug, name_pl, name_en, position) values ('test-kb', 'Testowa', 'Test', 999) $$, 'owner with MFA adds a category');
reset role;

-- ---------------------------------------------------------------- artykuły: kto może pisać
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated","aal":"aal2"}';
select throws_ok($$ insert into public.articles (slug, category_id, title, body) values ('user-article', (select id from public.article_categories where slug = 'basics'), 'Artykuł usera', 'Treść') $$, '42501', null, 'regular user cannot write articles');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.articles (slug, category_id, title, body) values ('mod-no-mfa', (select id from public.article_categories where slug = 'basics'), 'Bez MFA', 'Treść') $$, '42501', null, 'moderator without MFA cannot write articles');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal2"}';
select lives_ok($$ insert into public.articles (id, slug, category_id, title, body, level) values ('70000000-0000-0000-0000-0000000000b3', 'mod-draft', (select id from public.article_categories where slug = 'betaflight'), 'Szkic moderatora', '# Nagłówek', 'intermediate') $$, 'moderator with MFA writes a draft');
select throws_ok($$ insert into public.articles (slug, category_id, title, body, author_id) values ('as-owner', (select id from public.article_categories where slug = 'basics'), 'Podszywka', 'x', '00000000-0000-0000-0000-0000000000a3') $$, '42501', null, 'moderator cannot write as someone else');
select throws_ok($$ insert into public.articles (slug, category_id, title, body, is_demo) values ('demo-art', (select id from public.article_categories where slug = 'basics'), 'Demo', 'x', true) $$, '42501', null, 'nobody can mark articles as demo via API');
select throws_ok($$ insert into public.articles (slug, category_id, title, body) values ('Zły Slug!', (select id from public.article_categories where slug = 'basics'), 'Zły slug', 'x') $$, '23514', null, 'article slug is validated');
select throws_ok($$ insert into public.articles (slug, category_id, title, body, level) values ('bad-level', (select id from public.article_categories where slug = 'basics'), 'Zły poziom', 'x', 'expert') $$, '23514', null, 'article level is validated');
select throws_ok($$ update public.articles set comment_count = 99 where id = '70000000-0000-0000-0000-0000000000b3' $$, '42501', null, 'counters are not writable');
reset role;
select ok(exists (select 1 from public.admin_audit_log where action = 'articles.insert' and target_id = '70000000-0000-0000-0000-0000000000b3'), 'article write is audited');

-- Szkic niewidoczny publicznie.
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.articles where id = '70000000-0000-0000-0000-0000000000b3'), 0, 'anon does not see drafts');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.articles where id = '70000000-0000-0000-0000-0000000000b3'), 0, 'user does not see drafts');
select throws_ok($$ insert into public.comments (article_id, body) values ('70000000-0000-0000-0000-0000000000b3', 'Pod szkicem') $$, '42501', null, 'cannot comment on a draft article');
reset role;

-- Publikacja: czas ustawia baza.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal2"}';
select lives_ok($$ update public.articles set published_at = '2000-01-01' where id = '70000000-0000-0000-0000-0000000000b3' $$, 'moderator publishes own article');
reset role;
select ok((select published_at > now() - interval '1 minute' from public.articles where id = '70000000-0000-0000-0000-0000000000b3'), 'publication time is set by the database');
select is((select edited_at from public.articles where id = '70000000-0000-0000-0000-0000000000b3'), null, 'publishing is not an edit');

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.articles where id = '70000000-0000-0000-0000-0000000000b3'), 1, 'anon reads published article');
select throws_ok($$ update public.articles set title = 'Hack' where id = '70000000-0000-0000-0000-0000000000b3' $$, '42501', null, 'anon cannot edit articles');
reset role;

-- Owner pisze; moderator nie zmienia cudzego, owner zmienia każdy.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated","aal":"aal2"}';
select lives_ok($$ insert into public.articles (id, slug, category_id, title, body, published_at) values ('70000000-0000-0000-0000-0000000000a3', 'owner-article', (select id from public.article_categories where slug = 'regulations'), 'Artykuł ownera', 'Treść ownera', now()) $$, 'owner publishes an article');
select lives_ok($$ update public.articles set body = 'Poprawione przez ownera' where id = '70000000-0000-0000-0000-0000000000b3' $$, 'owner edits any article');
reset role;
select is((select body from public.articles where id = '70000000-0000-0000-0000-0000000000b3'), 'Poprawione przez ownera', 'owner edit applied');
select isnt((select edited_at from public.articles where id = '70000000-0000-0000-0000-0000000000b3'), null, 'edit of a published article sets edited_at');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal2"}';
update public.articles set title = 'Przejęte' where id = '70000000-0000-0000-0000-0000000000a3';
delete from public.articles where id = '70000000-0000-0000-0000-0000000000a3';
reset role;
select is((select title from public.articles where id = '70000000-0000-0000-0000-0000000000a3'), 'Artykuł ownera', 'moderator cannot edit or delete others'' articles');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal1"}';
update public.articles set title = 'Bez MFA' where id = '70000000-0000-0000-0000-0000000000b3';
reset role;
select is((select title from public.articles where id = '70000000-0000-0000-0000-0000000000b3'), 'Szkic moderatora', 'moderator without MFA cannot edit own article');

-- ---------------------------------------------------------------- miejscówki: prywatność lokalizacji
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated","aal":"aal1"}';
select lives_ok($$ insert into public.spots (id, name, description, terrain, obstacles, access) values ('60000000-0000-0000-0000-0000000000c3', 'Pole za lasem', 'Opis', 'field', 'Linia energetyczna', 'permission') $$, 'user adds a spot');
select is((select hide_exact from public.spots where id = '60000000-0000-0000-0000-0000000000c3'), true, 'exact location hidden by default');
select throws_ok($$ insert into public.spots (name, terrain) values ('Zły teren', 'space') $$, '23514', null, 'terrain is validated');
select throws_ok($$ insert into public.spots (name, terrain, author_id) values ('Cudza', 'field', '00000000-0000-0000-0000-0000000000e3') $$, '42501', null, 'cannot add spots as someone else');
select throws_ok($$ update public.spots set public_lat = 1 where id = '60000000-0000-0000-0000-0000000000c3' $$, '42501', null, 'public position is not writable');
select throws_ok($$ update public.spots set rating_avg = 5 where id = '60000000-0000-0000-0000-0000000000c3' $$, '42501', null, 'rating aggregate is not writable');
select lives_ok($$ insert into public.spot_locations (spot_id, lat, lng) values ('60000000-0000-0000-0000-0000000000c3', 52.229676, 21.012229) $$, 'author sets exact location');
select is((select lat from public.spot_locations where spot_id = '60000000-0000-0000-0000-0000000000c3'), 52.229676::numeric, 'author reads own exact location');
select throws_ok($$ insert into public.spot_locations (spot_id, lat, lng) values ('60000000-0000-0000-0000-0000000000a3', 50, 20) $$, '42501', null, 'cannot set location of someone else''s spot');
reset role;
select is((select array[public_lat, public_lng] from public.spots where id = '60000000-0000-0000-0000-0000000000c3'), array[52.22000, 21.00000]::numeric[], 'public position is rounded to the grid');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.spot_locations where spot_id = '60000000-0000-0000-0000-0000000000c3'), 0, 'other users cannot read exact location');
select is((select count(*)::int from public.spots where id = '60000000-0000-0000-0000-0000000000c3'), 1, 'other users see the spot');
update public.spot_locations set lat = 10 where spot_id = '60000000-0000-0000-0000-0000000000c3';
update public.spots set name = 'Przejęta' where id = '60000000-0000-0000-0000-0000000000c3';
reset role;
select is((select lat from public.spot_locations where spot_id = '60000000-0000-0000-0000-0000000000c3'), 52.229676::numeric, 'others cannot move the spot');
select is((select name from public.spots where id = '60000000-0000-0000-0000-0000000000c3'), 'Pole za lasem', 'others cannot edit the spot');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated","aal":"aal2"}';
select is((select count(*)::int from public.spot_locations where spot_id = '60000000-0000-0000-0000-0000000000c3'), 0, 'even owner with MFA cannot read exact location');
reset role;

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select * from public.spot_locations $$, '42501', null, 'anon has no access to exact locations');
select is((select public_lat from public.spots where id = '60000000-0000-0000-0000-0000000000c3'), 52.22000::numeric, 'anon sees only the rounded position');
reset role;

-- Autor decyduje: pokazanie dokładnej pozycji i ponowne ukrycie.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated","aal":"aal1"}';
update public.spots set hide_exact = false where id = '60000000-0000-0000-0000-0000000000c3';
select is((select array[public_lat, public_lng] from public.spots where id = '60000000-0000-0000-0000-0000000000c3'), array[52.22968, 21.01223]::numeric[], 'author may show the exact position');
update public.spots set hide_exact = true where id = '60000000-0000-0000-0000-0000000000c3';
select is((select array[public_lat, public_lng] from public.spots where id = '60000000-0000-0000-0000-0000000000c3'), array[52.22000, 21.00000]::numeric[], 'hiding again restores the rounded position');
update public.spot_locations set lat = 50.061947, lng = 19.936856 where spot_id = '60000000-0000-0000-0000-0000000000c3';
select is((select array[public_lat, public_lng] from public.spots where id = '60000000-0000-0000-0000-0000000000c3'), array[50.06000, 19.95000]::numeric[], 'moving the spot recomputes the public position');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d3","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.spots (name, terrain) values ('Zbanowany', 'field') $$, '42501', null, 'banned user cannot add spots');
reset role;

-- ---------------------------------------------------------------- oceny (prywatne)
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.spot_ratings (spot_id, rating) values ('60000000-0000-0000-0000-0000000000c3', 5) $$, '42501', null, 'cannot rate own spot');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated","aal":"aal1"}';
select lives_ok($$ insert into public.spot_ratings (spot_id, rating) values ('60000000-0000-0000-0000-0000000000c3', 4) $$, 'user rates a spot');
select throws_ok($$ insert into public.spot_ratings (spot_id, rating) values ('60000000-0000-0000-0000-0000000000a3', 9) $$, '23514', null, 'rating must be 1-5');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal1"}';
select lives_ok($$ insert into public.spot_ratings (spot_id, rating) values ('60000000-0000-0000-0000-0000000000c3', 2) $$, 'second rating');
select is((select count(*)::int from public.spot_ratings where spot_id = '60000000-0000-0000-0000-0000000000c3'), 1, 'user sees only own rating');
reset role;
select is((select array[rating_avg, rating_count] from public.spots where id = '60000000-0000-0000-0000-0000000000c3'), array[3.00, 2]::numeric[], 'spot rating average and count');
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select throws_ok($$ select * from public.spot_ratings $$, '42501', null, 'anon cannot read individual ratings');
reset role;

-- ---------------------------------------------------------------- komentarze, zapisane, zgłoszenia
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated","aal":"aal1"}';
select lives_ok($$ insert into public.comments (id, spot_id, body) values ('71000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-0000000000c3', 'Byłem, polecam') $$, 'user comments on a spot');
select lives_ok($$ insert into public.comments (id, article_id, body) values ('71000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-0000000000b3', 'Dzięki za artykuł') $$, 'user comments on a published article');
select throws_ok($$ insert into public.comments (spot_id, article_id, body) values ('60000000-0000-0000-0000-0000000000c3', '70000000-0000-0000-0000-0000000000b3', 'Dwa cele') $$, '23514', null, 'comment has exactly one target');
select throws_ok($$ insert into public.comments (spot_id, parent_id, body) values ('60000000-0000-0000-0000-0000000000c3', '71000000-0000-0000-0000-000000000002', 'Zła odpowiedź') $$, '22023', null, 'reply must belong to the same spot');
select lives_ok($$ insert into public.bookmarks (article_id) values ('70000000-0000-0000-0000-0000000000b3') $$, 'user saves an article');
select lives_ok($$ insert into public.bookmarks (spot_id) values ('60000000-0000-0000-0000-0000000000c3') $$, 'user saves a spot');
select throws_ok($$ insert into public.bookmarks (spot_id) values ('60000000-0000-0000-0000-0000000000c3') $$, '23505', null, 'spot saved once');
select throws_ok($$ insert into public.bookmarks (article_id, spot_id) values ('70000000-0000-0000-0000-0000000000b3', '60000000-0000-0000-0000-0000000000a3') $$, '23514', null, 'bookmark has exactly one target');
select lives_ok($$ insert into public.reports (target_type, spot_id, reason) values ('spot', '60000000-0000-0000-0000-0000000000c3', 'illegal') $$, 'user reports a spot');
reset role;
select is((select comment_count from public.spots where id = '60000000-0000-0000-0000-0000000000c3'), 1, 'spot comment counter');
select is((select comment_count from public.articles where id = '70000000-0000-0000-0000-0000000000b3'), 1, 'article comment counter');
select ok(exists (select 1 from public.notifications where recipient_id = '00000000-0000-0000-0000-0000000000c3' and type = 'comment' and spot_id = '60000000-0000-0000-0000-0000000000c3'), 'spot author is notified about a comment');
select ok(exists (select 1 from public.notifications where recipient_id = '00000000-0000-0000-0000-0000000000b3' and type = 'comment' and article_id = '70000000-0000-0000-0000-0000000000b3'), 'article author is notified about a comment');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.reports (target_type, spot_id, reason) values ('spot', '60000000-0000-0000-0000-0000000000c3', 'other') $$, '42501', null, 'cannot report own spot');
reset role;

-- ---------------------------------------------------------------- zdjęcia miejscówek
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated","aal":"aal1"}';
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('spot-media', '00000000-0000-0000-0000-0000000000c3/60000000-0000-0000-0000-0000000000c3/a.jpg', '00000000-0000-0000-0000-0000000000c3') $$, 'upload to own spot folder');
select lives_ok($$ insert into public.spot_media (spot_id, path) values ('60000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c3/60000000-0000-0000-0000-0000000000c3/a.jpg') $$, 'author attaches a photo');
select throws_ok($$ insert into public.spot_media (spot_id, path, position) values ('60000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c3/60000000-0000-0000-0000-0000000000c3/missing.jpg', 1) $$, '22023', 'media file not found', 'spot photo must exist in storage');
select throws_ok($$ insert into public.spot_media (spot_id, path, position) values ('60000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c3/60000000-0000-0000-0000-0000000000c3/a.gif', 1) $$, '22023', null, 'spot photo must be webp or jpg');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('spot-media', '00000000-0000-0000-0000-0000000000c3/60000000-0000-0000-0000-0000000000a3/x.jpg') $$, '42501', null, 'cannot upload into a folder of someone else''s spot');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('article-media', '00000000-0000-0000-0000-0000000000c3/x.webp') $$, '42501', null, 'regular user cannot upload article images');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.spot_media (spot_id, path) values ('60000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c3/60000000-0000-0000-0000-0000000000c3/a.jpg') $$, '42501', null, 'cannot attach photos to someone else''s spot');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal2"}';
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('article-media', '00000000-0000-0000-0000-0000000000b3/img.webp', '00000000-0000-0000-0000-0000000000b3') $$, 'staff with MFA uploads article images to own folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('article-media', '00000000-0000-0000-0000-0000000000a3/img.webp') $$, '42501', null, 'staff cannot upload into another folder');
reset role;
-- Bez MFA nie doda nowego pliku, ale własny może zawsze usunąć.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('article-media', '00000000-0000-0000-0000-0000000000b3/img2.webp') $$, '42501', null, 'staff without MFA cannot upload article images');
select is((select count(*)::int from storage.objects where bucket_id = 'article-media' and name like '00000000-0000-0000-0000-0000000000b3/%'), 1, 'owner of the folder sees own article image');
reset role;

-- ---------------------------------------------------------------- moderacja miejscówek
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated","aal":"aal2"}';
select throws_ok($$ select public.mod_set_spot_hidden('60000000-0000-0000-0000-0000000000c3', true, 'x') $$, '42501', null, 'user cannot hide spots');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal1"}';
select throws_ok($$ select public.mod_set_spot_hidden('60000000-0000-0000-0000-0000000000c3', true, 'x') $$, null, null, 'moderator without MFA cannot hide spots');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal2"}';
select lives_ok($$ select public.mod_set_spot_hidden('60000000-0000-0000-0000-0000000000c3', true, 'Teren prywatny') $$, 'moderator with MFA hides a spot');
select throws_ok($$ select public.mod_set_spot_hidden('60000000-0000-0000-0000-0000000000a3', true, 'x') $$, '42501', null, 'moderator cannot hide owner''s spot');
reset role;
select ok(exists (select 1 from public.admin_audit_log where action = 'spot.hide' and target_id = '60000000-0000-0000-0000-0000000000c3'), 'spot moderation is audited');
select ok(exists (select 1 from public.notifications where recipient_id = '00000000-0000-0000-0000-0000000000c3' and type = 'moderation' and spot_id = '60000000-0000-0000-0000-0000000000c3'), 'author is notified about moderation');

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.spots where id = '60000000-0000-0000-0000-0000000000c3'), 0, 'hidden spot is not public');
select is((select count(*)::int from public.comments where spot_id = '60000000-0000-0000-0000-0000000000c3'), 0, 'comments of a hidden spot are not public');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into public.comments (spot_id, body) values ('60000000-0000-0000-0000-0000000000c3', 'Ukryta') $$, '42501', null, 'cannot comment on a hidden spot');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated","aal":"aal1"}';
select is((select count(*)::int from public.spots where id = '60000000-0000-0000-0000-0000000000c3'), 1, 'author still sees own hidden spot');
select throws_ok($$ update public.spots set hidden_at = null where id = '60000000-0000-0000-0000-0000000000c3' $$, '42501', null, 'author cannot unhide own spot');
reset role;

-- ---------------------------------------------------------------- limit dodawania miejscówek
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated","aal":"aal1"}';
select throws_ok($$ do $x$ begin for i in 1..11 loop insert into public.spots (name, terrain) values ('Seria ' || i, 'field'); end loop; end $x$ $$, 'P0429', 'rate_limited', 'spot creation is rate limited');
reset role;

-- ---------------------------------------------------------------- usunięcie artykułu
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated","aal":"aal2"}';
delete from public.articles where id = '70000000-0000-0000-0000-0000000000b3';
reset role;
select is((select count(*)::int from public.articles where id = '70000000-0000-0000-0000-0000000000b3'), 0, 'moderator deletes own article');
select is((select count(*)::int from public.comments where id = '71000000-0000-0000-0000-000000000002'), 0, 'article comments are deleted with it');

select * from finish();
rollback;
