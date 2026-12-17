-- Zdjęcia postów: oprócz WebP także JPEG.
-- Safari na iPhonie nie koduje WebP z canvas, więc aplikacja zapisuje wtedy JPEG (1600 px, ~200–500 KB).
-- Pozostałe reguły (szkic autora, folder, limity, istnienie pliku) bez zmian.

create or replace function private.post_media_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_author uuid;
  v_max int;
begin
  select author_id into v_author from public.posts
    where id = new.post_id and published_at is null;
  -- Triggery działają przed RLS: tu też odmawiamy dla cudzych i opublikowanych postów.
  if v_author is null or (auth.uid() is not null and v_author <> auth.uid()) then
    raise exception 'media can be added only to own draft' using errcode = '42501';
  end if;
  if new.path !~ ('^' || v_author::text || '/' || new.post_id::text || '/[A-Za-z0-9._-]{1,80}$') then
    raise exception 'media path must be <author>/<post>/<file>' using errcode = '22023';
  end if;
  if new.kind = 'image' and new.path !~ '\.(webp|jpg)$' then
    raise exception 'images must be webp or jpg' using errcode = '22023';
  end if;
  if new.kind = 'video' and new.path !~ '\.(mp4|webm|mov)$' then
    raise exception 'video must be mp4, webm or mov' using errcode = '22023';
  end if;
  v_max := case new.kind when 'image' then 4 else 1 end;
  if (select count(*) from public.post_media m where m.post_id = new.post_id and m.kind = new.kind) >= v_max then
    raise exception 'too many media of this kind' using errcode = '22023';
  end if;
  -- Plik musi istnieć w storage i należeć do autora.
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'post-media' and o.name = new.path
      and coalesce(o.owner_id::text, o.owner::text) = v_author::text
  ) then
    raise exception 'media file not found' using errcode = '22023';
  end if;
  new.created_at := now();
  return new;
end $$;

update storage.buckets
  set allowed_mime_types = array['image/webp', 'image/jpeg', 'video/mp4', 'video/webm', 'video/quicktime']
  where id = 'post-media';
