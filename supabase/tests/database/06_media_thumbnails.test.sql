-- Miniatury zdjęć: kolumna thumb_path w post_media / build_media / spot_media,
-- walidacja w bazie, limity wysyłki z miejscem na miniatury, usuwanie przez moderację.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------------------------------------------------------------- dane testowe
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a6', 't-owner@test.local', '{"username":"t_owner"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c6', 't-alice@test.local', '{"username":"t_alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d6', 't-bob@test.local', '{"username":"t_bob"}', 'authenticated', 'authenticated');

do $$ begin
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000a6', 'owner');
  perform set_config('fpv.allow_owner_change', '', true);
  insert into public.posts (id, author_id, body, published_at) values
    ('60000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000c6', 'Szkic z miniaturą', null);
  insert into public.builds (id, author_id, name, category, published_at) values
    ('61000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000c6', 'Build z miniaturą', '5inch', now());
  insert into public.spots (id, author_id, name, terrain) values
    ('62000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000c6', 'Miejscówka z miniaturą', 'field');
  -- Plik Boba (do testu: miniatura musi należeć do autora).
  insert into storage.objects (bucket_id, name, owner_id) values
    ('build-media', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/bob-t.webp', '00000000-0000-0000-0000-0000000000d6');
end $$;

select has_column('public', 'post_media', 'thumb_path', 'post_media has thumb_path');
select has_column('public', 'build_media', 'thumb_path', 'build_media has thumb_path');
select has_column('public', 'spot_media', 'thumb_path', 'spot_media has thumb_path');
select ok(has_column_privilege('authenticated', 'public.build_media', 'thumb_path', 'INSERT'), 'authenticated may insert thumb_path');
select ok(not has_column_privilege('authenticated', 'public.build_media', 'thumb_path', 'UPDATE'), 'thumb_path cannot be updated later');

-- ---------------------------------------------------------------- build: wysyłka oryginału i miniatury
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}';
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('build-media', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/1.webp', '00000000-0000-0000-0000-0000000000c6') $$, 'upload original');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('build-media', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/1-t.webp', '00000000-0000-0000-0000-0000000000c6') $$, 'upload thumbnail next to original');
select throws_ok($$ insert into public.build_media (build_id, path, thumb_path) values ('61000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/1.webp', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/none-t.webp') $$, '22023', 'thumbnail file not found', 'thumbnail must exist in storage');
select throws_ok($$ insert into public.build_media (build_id, path, thumb_path) values ('61000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/1.webp', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/bob-t.webp') $$, '22023', 'thumbnail file not found', 'thumbnail must belong to the author');
select throws_ok($$ insert into public.build_media (build_id, path, thumb_path) values ('61000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/1.webp', '00000000-0000-0000-0000-0000000000c6/other/1-t.webp') $$, '22023', null, 'thumbnail must be in the same folder');
select throws_ok($$ insert into public.build_media (build_id, path, thumb_path) values ('61000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/1.webp', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/1.webp') $$, '22023', 'thumbnail must be a separate file', 'thumbnail cannot be the original');
select lives_ok($$ insert into public.build_media (build_id, path, thumb_path, width, height) values ('61000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/1.webp', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/1-t.webp', 1600, 900) $$, 'author attaches image with thumbnail');
select is((select thumb_path from public.build_media where build_id = '61000000-0000-0000-0000-0000000000c6'), '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/1-t.webp', 'thumbnail path stored');

-- Bez miniatury (np. stare zdjęcia) nadal można dodać zdjęcie.
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('build-media', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/2.jpg', '00000000-0000-0000-0000-0000000000c6') $$, 'upload second original');
select lives_ok($$ insert into public.build_media (build_id, path, position) values ('61000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000c6/61000000-0000-0000-0000-0000000000c6/2.jpg', 1) $$, 'image without thumbnail still allowed');

-- ---------------------------------------------------------------- post: miniatury zdjęć i klatka filmu
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('post-media', '00000000-0000-0000-0000-0000000000c6/60000000-0000-0000-0000-0000000000c6/0.webp', '00000000-0000-0000-0000-0000000000c6') $$, 'upload post image');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('post-media', '00000000-0000-0000-0000-0000000000c6/60000000-0000-0000-0000-0000000000c6/0-t.webp', '00000000-0000-0000-0000-0000000000c6') $$, 'upload post thumbnail');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('post-media', '00000000-0000-0000-0000-0000000000c6/60000000-0000-0000-0000-0000000000c6/1.mp4', '00000000-0000-0000-0000-0000000000c6') $$, 'upload post video');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('post-media', '00000000-0000-0000-0000-0000000000c6/60000000-0000-0000-0000-0000000000c6/1-t.jpg', '00000000-0000-0000-0000-0000000000c6') $$, 'upload video poster frame');
select throws_ok($$ insert into public.post_media (post_id, kind, path, thumb_path, position) values ('60000000-0000-0000-0000-0000000000c6', 'video', '00000000-0000-0000-0000-0000000000c6/60000000-0000-0000-0000-0000000000c6/1.mp4', '00000000-0000-0000-0000-0000000000c6/60000000-0000-0000-0000-0000000000c6/1-t.mp4', 1) $$, '22023', null, 'video poster must be webp/jpg');
select lives_ok($$ insert into public.post_media (post_id, kind, path, thumb_path, position) values ('60000000-0000-0000-0000-0000000000c6', 'video', '00000000-0000-0000-0000-0000000000c6/60000000-0000-0000-0000-0000000000c6/1.mp4', '00000000-0000-0000-0000-0000000000c6/60000000-0000-0000-0000-0000000000c6/1-t.jpg', 1) $$, 'video with poster frame');
select lives_ok($$ insert into public.post_media (post_id, kind, path, thumb_path) values ('60000000-0000-0000-0000-0000000000c6', 'image', '00000000-0000-0000-0000-0000000000c6/60000000-0000-0000-0000-0000000000c6/0.webp', '00000000-0000-0000-0000-0000000000c6/60000000-0000-0000-0000-0000000000c6/0-t.webp') $$, 'post image with thumbnail');

-- Limit folderu posta: 4 zdjęcia + 4 miniatury + film + klatka filmu = 10 plików (są już 4).
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) select 'post-media', '00000000-0000-0000-0000-0000000000c6/60000000-0000-0000-0000-0000000000c6/f' || g || '.webp', '00000000-0000-0000-0000-0000000000c6' from generate_series(1, 6) g $$, 'post folder accepts 10 files');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('post-media', '00000000-0000-0000-0000-0000000000c6/60000000-0000-0000-0000-0000000000c6/x.webp', '00000000-0000-0000-0000-0000000000c6') $$, '42501', null, 'post folder rejects the 11th file');

-- ---------------------------------------------------------------- miejscówka: limit 12 plików w folderze
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) select 'spot-media', '00000000-0000-0000-0000-0000000000c6/62000000-0000-0000-0000-0000000000c6/s' || g || '.webp', '00000000-0000-0000-0000-0000000000c6' from generate_series(1, 12) g $$, 'spot folder accepts 12 files');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('spot-media', '00000000-0000-0000-0000-0000000000c6/62000000-0000-0000-0000-0000000000c6/x.webp', '00000000-0000-0000-0000-0000000000c6') $$, '42501', null, 'spot folder rejects the 13th file');
select lives_ok($$ insert into public.spot_media (spot_id, path, thumb_path) values ('62000000-0000-0000-0000-0000000000c6', '00000000-0000-0000-0000-0000000000c6/62000000-0000-0000-0000-0000000000c6/s1.webp', '00000000-0000-0000-0000-0000000000c6/62000000-0000-0000-0000-0000000000c6/s2.webp') $$, 'spot image with thumbnail');
reset role;

-- ---------------------------------------------------------------- moderacja usuwa też miniatury
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a6","role":"authenticated","aal":"aal2"}';
select is((select jsonb_array_length(public.mod_delete_content('build', '61000000-0000-0000-0000-0000000000c6', 'test miniatur') -> 'paths')), 3, 'build removal returns originals and thumbnail');
select is((select (public.mod_delete_content('spot', '62000000-0000-0000-0000-0000000000c6', 'test miniatur') -> 'paths') ? '00000000-0000-0000-0000-0000000000c6/62000000-0000-0000-0000-0000000000c6/s2.webp'), true, 'spot removal returns the thumbnail path');
reset role;

select * from finish();
rollback;
