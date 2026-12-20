-- Klatka filmu jako miniaturka (plakat) w post_media.thumb_path.
--   * Film może mieć miniaturę: ten sam folder, webp/jpg, plik autora (wspólna kontrola check_media_thumb).
--   * Limit folderu posta: 4 zdjęcia + 4 miniatury + film + klatka filmu = 10 plików (było 9).
-- Klatkę wyciąga przeglądarka przy wysyłce filmu; starsze filmy bez niej pokazują pierwszą klatkę z pliku.

create or replace function private.post_media_thumb_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.check_media_thumb('post-media', new.path, new.thumb_path,
    (select author_id from public.posts where id = new.post_id));
  return new;
end $$;

create or replace function private.post_media_upload_allowed(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_name);
  v_post uuid;
begin
  if auth.uid() is null or private.is_banned() or array_length(v_parts, 1) <> 2 then
    return false;
  end if;
  if v_parts[1] <> auth.uid()::text or v_parts[2] !~ '^[0-9a-f-]{36}$' then
    return false;
  end if;
  v_post := v_parts[2]::uuid;
  if not exists (select 1 from public.posts p where p.id = v_post and p.author_id = auth.uid() and p.published_at is null) then
    return false;
  end if;
  if (select count(*) from storage.objects o where o.bucket_id = 'post-media' and o.name like v_parts[1] || '/' || v_parts[2] || '/%') >= 10 then
    return false;
  end if;
  if (select count(*) from storage.objects o
        where o.bucket_id = 'post-media' and o.name like v_parts[1] || '/%' and o.created_at > now() - interval '1 day') >= 60 then
    return false;
  end if;
  return true;
end $$;
