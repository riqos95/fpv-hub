-- =============================================================================
-- FPV HUB: miniatury zdjęć zapisywane przy wysyłce (bez płatnych transformacji obrazów)
--   * kolumna thumb_path w post_media, build_media, spot_media (null = brak miniatury,
--     np. zdjęcia sprzed tej zmiany; aplikacja pokazuje wtedy oryginał)
--   * walidacja miniatury w bazie (folder autora, format, istnienie pliku)
--   * limity plików w folderze i na dobę podniesione o miejsce na miniatury
--   * mod_delete_content zwraca też ścieżki miniatur do usunięcia
-- =============================================================================

alter table public.post_media add column thumb_path text unique;
alter table public.build_media add column thumb_path text unique;
alter table public.spot_media add column thumb_path text unique;

grant insert (thumb_path) on public.post_media to authenticated;
grant insert (thumb_path) on public.build_media to authenticated;
grant insert (thumb_path) on public.spot_media to authenticated;

-- Wspólna kontrola miniatury: ten sam folder co oryginał, webp/jpg, plik istnieje i należy do autora.
create function private.check_media_thumb(p_bucket text, p_path text, p_thumb text, p_author uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_thumb is null then
    return;
  end if;
  if p_thumb = p_path then
    raise exception 'thumbnail must be a separate file' using errcode = '22023';
  end if;
  if p_thumb !~ ('^' || regexp_replace(p_path, '[^/]+$', '') || '[A-Za-z0-9._-]{1,80}\.(webp|jpg)$')
     or p_path !~ ('^' || p_author::text || '/') then
    raise exception 'thumbnail must be a webp/jpg file in the same folder' using errcode = '22023';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = p_bucket and o.name = p_thumb
      and coalesce(o.owner_id::text, o.owner::text) = p_author::text
  ) then
    raise exception 'thumbnail file not found' using errcode = '22023';
  end if;
end $$;
revoke all on function private.check_media_thumb(text, text, text, uuid) from public;

create function private.post_media_thumb_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.thumb_path is not null and new.kind <> 'image' then
    raise exception 'only images have thumbnails' using errcode = '22023';
  end if;
  perform private.check_media_thumb('post-media', new.path, new.thumb_path,
    (select author_id from public.posts where id = new.post_id));
  return new;
end $$;

create function private.build_media_thumb_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.check_media_thumb('build-media', new.path, new.thumb_path,
    (select author_id from public.builds where id = new.build_id));
  return new;
end $$;

create function private.spot_media_thumb_check()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.check_media_thumb('spot-media', new.path, new.thumb_path,
    (select author_id from public.spots where id = new.spot_id));
  return new;
end $$;

-- Nazwy "*_thumb_check" sortują się po "*_before_insert": najpierw główna walidacja, potem miniatura.
create trigger post_media_thumb_check before insert on public.post_media
  for each row execute function private.post_media_thumb_check();
create trigger build_media_thumb_check before insert on public.build_media
  for each row execute function private.build_media_thumb_check();
create trigger spot_media_thumb_check before insert on public.spot_media
  for each row execute function private.spot_media_thumb_check();

-- -----------------------------------------------------------------------------
-- Limity wysyłki: miniatura to drugi plik na każde zdjęcie.
-- Post: 4 zdjęcia + 4 miniatury + 1 film = 9. Build / miejscówka: 4 + 4 + zapas na wymianę = 12.
-- Na dobę: 60 plików na użytkownika w każdym buckecie (było 30).
-- -----------------------------------------------------------------------------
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
  if (select count(*) from storage.objects o where o.bucket_id = 'post-media' and o.name like v_parts[1] || '/' || v_parts[2] || '/%') >= 9 then
    return false;
  end if;
  if (select count(*) from storage.objects o
        where o.bucket_id = 'post-media' and o.name like v_parts[1] || '/%' and o.created_at > now() - interval '1 day') >= 60 then
    return false;
  end if;
  return true;
end $$;

create or replace function private.build_media_upload_allowed(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_name);
begin
  if auth.uid() is null or private.is_banned() or array_length(v_parts, 1) <> 2 then
    return false;
  end if;
  if v_parts[1] <> auth.uid()::text or v_parts[2] !~ '^[0-9a-f-]{36}$' then
    return false;
  end if;
  if not exists (select 1 from public.builds b where b.id = v_parts[2]::uuid and b.author_id = auth.uid()) then
    return false;
  end if;
  if (select count(*) from storage.objects o where o.bucket_id = 'build-media' and o.name like v_parts[1] || '/' || v_parts[2] || '/%') >= 12 then
    return false;
  end if;
  if (select count(*) from storage.objects o
        where o.bucket_id = 'build-media' and o.name like v_parts[1] || '/%' and o.created_at > now() - interval '1 day') >= 60 then
    return false;
  end if;
  return true;
end $$;

create or replace function private.spot_media_upload_allowed(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_name);
begin
  if auth.uid() is null or private.is_banned() or array_length(v_parts, 1) <> 2 then
    return false;
  end if;
  if v_parts[1] <> auth.uid()::text or v_parts[2] !~ '^[0-9a-f-]{36}$' then
    return false;
  end if;
  if not exists (select 1 from public.spots s where s.id = v_parts[2]::uuid and s.author_id = auth.uid()) then
    return false;
  end if;
  if (select count(*) from storage.objects o where o.bucket_id = 'spot-media' and o.name like v_parts[1] || '/' || v_parts[2] || '/%') >= 12 then
    return false;
  end if;
  if (select count(*) from storage.objects o
        where o.bucket_id = 'spot-media' and o.name like v_parts[1] || '/%' and o.created_at > now() - interval '1 day') >= 60 then
    return false;
  end if;
  return true;
end $$;

-- -----------------------------------------------------------------------------
-- mod_delete_content: jak w Etapie 7, ale ścieżki plików obejmują miniatury.
-- -----------------------------------------------------------------------------
create or replace function public.mod_delete_content(p_type text, p_id uuid, p_reason text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_author uuid;
  v_old    jsonb;
  v_bucket text;
  v_paths  text[] := '{}';
begin
  perform private.require_staff_mfa(false);
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then
    raise exception 'reason must be 3-500 characters' using errcode = '22023';
  end if;

  case p_type
    when 'post' then
      select author_id, to_jsonb(p) into v_author, v_old from public.posts p where id = p_id;
      v_bucket := 'post-media';
      select coalesce(array_agg(x), '{}') into v_paths
        from public.post_media m, unnest(array[m.path, m.thumb_path]) x where m.post_id = p_id and x is not null;
    when 'comment' then
      select author_id, to_jsonb(c) into v_author, v_old from public.comments c where id = p_id;
    when 'build' then
      select author_id, to_jsonb(b) into v_author, v_old from public.builds b where id = p_id;
      v_bucket := 'build-media';
      select coalesce(array_agg(x), '{}') into v_paths
        from public.build_media m, unnest(array[m.path, m.thumb_path]) x where m.build_id = p_id and x is not null;
    when 'review' then
      select author_id, to_jsonb(r) into v_author, v_old from public.component_reviews r where id = p_id;
    when 'spot' then
      select author_id, to_jsonb(s) - 'public_lat' - 'public_lng' into v_author, v_old
        from public.spots s where id = p_id;
      v_bucket := 'spot-media';
      select coalesce(array_agg(x), '{}') into v_paths
        from public.spot_media m, unnest(array[m.path, m.thumb_path]) x where m.spot_id = p_id and x is not null;
    else
      raise exception 'invalid content type' using errcode = '22023';
  end case;

  if v_old is null then
    raise exception 'content not found' using errcode = '22023';
  end if;
  if not private.is_owner() and private.is_owner(v_author) then
    raise exception 'moderators cannot moderate owner content' using errcode = '42501';
  end if;

  case p_type
    when 'post' then delete from public.posts where id = p_id;
    when 'comment' then delete from public.comments where id = p_id;
    when 'build' then delete from public.builds where id = p_id;
    when 'review' then delete from public.component_reviews where id = p_id;
    when 'spot' then delete from public.spots where id = p_id;
  end case;

  perform private.write_audit(
    p_type || '.delete', p_type || 's', p_id::text, v_old,
    jsonb_build_object('reason', btrim(p_reason), 'files', to_jsonb(v_paths))
  );

  if v_author is not null and v_author <> auth.uid() then
    insert into public.notifications (recipient_id, actor_id, type, detail)
    values (v_author, null, 'removed', p_type);
  end if;

  return jsonb_build_object('bucket', v_bucket, 'paths', to_jsonb(v_paths));
end $$;
