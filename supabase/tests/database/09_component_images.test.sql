-- Zdjęcia części: wysyłka tylko do dozwolonej części (własne zgłoszenie pending / owner z MFA),
-- ścieżki ustawia wyłącznie RPC set_component_image.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a9', 'i-owner@test.local', '{"username":"i_owner"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c9', 'i-alice@test.local', '{"username":"i_alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d9', 'i-bob@test.local', '{"username":"i_bob"}', 'authenticated', 'authenticated');
do $$ begin
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000a9', 'owner');
  perform set_config('fpv.allow_owner_change', '', true);
  insert into public.components (id, category_id, name, manufacturer, source_url, status, verified) values
    ('29000000-0000-0000-0000-000000000001', (select id from public.component_categories where slug = 'frames'), 'Rama katalogowa', 'Test', 'https://example.com/a', 'approved', true);
end $$;

select has_column('public', 'components', 'image_thumb_path', 'components.image_thumb_path exists');
select ok(not has_column_privilege('authenticated', 'public.components', 'image_path', 'INSERT'), 'image_path cannot be inserted by client');
select ok(not has_column_privilege('authenticated', 'public.components', 'image_path', 'UPDATE'), 'image_path cannot be updated by client');
select ok(not has_function_privilege('anon', 'public.set_component_image(uuid, text, text)', 'EXECUTE'), 'anon cannot set images');

-- ---------------------------------------------------------------- autor zgłoszenia
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c9","role":"authenticated","aal":"aal1"}';
insert into public.components (id, category_id, name, manufacturer, source_url)
  values ('29000000-0000-0000-0000-000000000002', (select id from public.component_categories where slug = 'motors'), 'Silnik alice', 'Test', 'https://example.com/s');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('component-media', '00000000-0000-0000-0000-0000000000c9/29000000-0000-0000-0000-000000000002/1.webp', '00000000-0000-0000-0000-0000000000c9') $$, 'author uploads to own pending part');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('component-media', '00000000-0000-0000-0000-0000000000c9/29000000-0000-0000-0000-000000000002/1-t.webp', '00000000-0000-0000-0000-0000000000c9') $$, 'author uploads thumbnail');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('component-media', '00000000-0000-0000-0000-0000000000c9/29000000-0000-0000-0000-000000000001/x.webp', '00000000-0000-0000-0000-0000000000c9') $$, '42501', null, 'user cannot upload to a catalog part');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('component-media', '00000000-0000-0000-0000-0000000000d9/29000000-0000-0000-0000-000000000002/x.webp', '00000000-0000-0000-0000-0000000000c9') $$, '42501', null, 'user cannot upload into someone else''s folder');
select throws_ok($$ select public.set_component_image('29000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c9/29000000-0000-0000-0000-000000000002/nie-ma.webp') $$, '22023', null, 'missing file rejected');
select throws_ok($$ select public.set_component_image('29000000-0000-0000-0000-000000000002', 'https://evil.example/x.webp') $$, '22023', null, 'external URL rejected');
select lives_ok($$ select public.set_component_image('29000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c9/29000000-0000-0000-0000-000000000002/1.webp', '00000000-0000-0000-0000-0000000000c9/29000000-0000-0000-0000-000000000002/1-t.webp') $$, 'author sets image of own submission');
select is((select image_thumb_path from public.components where id = '29000000-0000-0000-0000-000000000002'), '00000000-0000-0000-0000-0000000000c9/29000000-0000-0000-0000-000000000002/1-t.webp', 'thumbnail saved');
select throws_ok($$ select public.set_component_image('29000000-0000-0000-0000-000000000001', null) $$, '42501', null, 'user cannot change catalog part image');

-- ---------------------------------------------------------------- inny użytkownik
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000d9","role":"authenticated","aal":"aal1"}';
select throws_ok($$ select public.set_component_image('29000000-0000-0000-0000-000000000002', null) $$, '42501', null, 'other user cannot clear the image');

-- ---------------------------------------------------------------- po zatwierdzeniu autor nie zmienia zdjęcia
reset role;
update public.components set status = 'approved' where id = '29000000-0000-0000-0000-000000000002';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c9","role":"authenticated","aal":"aal1"}';
select throws_ok($$ select public.set_component_image('29000000-0000-0000-0000-000000000002', null) $$, '42501', null, 'author cannot change image after approval');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('component-media', '00000000-0000-0000-0000-0000000000c9/29000000-0000-0000-0000-000000000002/2.webp', '00000000-0000-0000-0000-0000000000c9') $$, '42501', null, 'no uploads after approval');

-- ---------------------------------------------------------------- owner
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a9","role":"authenticated","aal":"aal1"}';
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('component-media', '00000000-0000-0000-0000-0000000000a9/29000000-0000-0000-0000-000000000001/o.webp', '00000000-0000-0000-0000-0000000000a9') $$, '42501', null, 'owner without MFA cannot upload');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a9","role":"authenticated","aal":"aal2"}';
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id) values ('component-media', '00000000-0000-0000-0000-0000000000a9/29000000-0000-0000-0000-000000000002/o.jpg', '00000000-0000-0000-0000-0000000000a9') $$, 'owner with MFA uploads to any part');
select is(
  (select public.set_component_image('29000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a9/29000000-0000-0000-0000-000000000002/o.jpg') -> 'paths'),
  '["00000000-0000-0000-0000-0000000000c9/29000000-0000-0000-0000-000000000002/1.webp", "00000000-0000-0000-0000-0000000000c9/29000000-0000-0000-0000-000000000002/1-t.webp"]'::jsonb,
  'replacing returns old files to delete');
select is((select image_thumb_path from public.components where id = '29000000-0000-0000-0000-000000000002'), null, 'thumbnail cleared when not given');
select lives_ok($$ delete from storage.objects where bucket_id = 'component-media' and name like '00000000-0000-0000-0000-0000000000c9/%' $$, 'owner with MFA deletes old files');
reset role;
select is((select count(*)::int from storage.objects where name like '00000000-0000-0000-0000-0000000000c9/%'), 0, 'old files removed');

select * from finish();
rollback;
