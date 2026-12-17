-- =============================================================================
-- Zdjęcia części: WŁASNE zdjęcia (owner w panelu, użytkownik przy zgłoszeniu).
-- Bez zdjęć producentów. Gdy części brak zdjęcia, aplikacja rysuje ilustrację kategorii.
--   * bucket `component-media` (publiczny odczyt, WebP/JPEG, 2 MB), folder <uid>/<id części>/
--   * wysyłka: owner z MFA do dowolnej części; autor tylko do własnego zgłoszenia „pending”;
--     maks. 4 pliki w folderze części i 20 plików na dobę
--   * image_path / image_thumb_path ustawia wyłącznie RPC set_component_image
--     (sprawdza folder, format i istnienie pliku); zwraca stare ścieżki do usunięcia
-- =============================================================================

alter table public.components
  add column image_thumb_path text check (image_thumb_path is null or char_length(image_thumb_path) <= 300);

-- Klient nie zapisuje ścieżek zdjęć bezpośrednio (tylko przez RPC).
revoke insert, update on public.components from authenticated;
grant insert (id, category_id, name, manufacturer, specs, price_pln, description, compatibility, is_demo, verified, source_url)
  on public.components to authenticated;
grant update (category_id, name, manufacturer, specs, price_pln, description, compatibility, is_demo, verified, source_url)
  on public.components to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('component-media', 'component-media', true, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Czy bieżąca osoba może dodać/zmienić zdjęcie części.
create function private.can_set_component_image(p_component uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and not private.is_banned() and exists (
    select 1 from public.components c
    where c.id = p_component
      and (private.is_owner_mfa() or (c.created_by = auth.uid() and c.status = 'pending'))
  )
$$;
revoke all on function private.can_set_component_image(uuid) from public;
grant execute on function private.can_set_component_image(uuid) to authenticated;

create function private.component_media_upload_allowed(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_name);
begin
  if auth.uid() is null or array_length(v_parts, 1) <> 2 then
    return false;
  end if;
  if v_parts[1] <> auth.uid()::text or v_parts[2] !~ '^[0-9a-f-]{36}$' then
    return false;
  end if;
  if not private.can_set_component_image(v_parts[2]::uuid) then
    return false;
  end if;
  if (select count(*) from storage.objects o
        where o.bucket_id = 'component-media' and o.name like v_parts[1] || '/' || v_parts[2] || '/%') >= 4 then
    return false;
  end if;
  if (select count(*) from storage.objects o
        where o.bucket_id = 'component-media' and o.name like v_parts[1] || '/%'
          and o.created_at > now() - interval '1 day') >= 20 then
    return false;
  end if;
  return true;
end $$;
revoke all on function private.component_media_upload_allowed(text) from public;
grant execute on function private.component_media_upload_allowed(text) to authenticated;

create policy "component-media: upload to allowed part"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'component-media' and private.component_media_upload_allowed(name));
create policy "component-media: read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'component-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "component-media: delete own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'component-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "component-media: staff with MFA reads"
  on storage.objects for select to authenticated
  using (bucket_id = 'component-media' and (select private.is_staff_mfa()));
create policy "component-media: staff with MFA deletes"
  on storage.objects for delete to authenticated
  using (bucket_id = 'component-media' and (select private.is_staff_mfa()));

-- -----------------------------------------------------------------------------
-- set_component_image: ustawia (albo czyści, gdy p_path is null) zdjęcie części.
-- Plik musi leżeć w <uid>/<id części>/ wywołującego i należeć do niego.
-- Zwraca {paths[]} poprzednich plików do usunięcia przez Storage API.
-- -----------------------------------------------------------------------------
create function public.set_component_image(p_id uuid, p_path text, p_thumb text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_old    public.components;
  v_prefix text := auth.uid()::text || '/' || p_id::text || '/';
  v_paths  text[] := '{}';
begin
  if not private.can_set_component_image(p_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v_old from public.components where id = p_id for update;

  if p_path is not null then
    if p_path !~ ('^' || v_prefix || '[A-Za-z0-9._-]{1,80}\.(webp|jpg)$') then
      raise exception 'image must be a webp/jpg file in own part folder' using errcode = '22023';
    end if;
    if not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'component-media' and o.name = p_path
        and coalesce(o.owner_id::text, o.owner::text) = auth.uid()::text
    ) then
      raise exception 'image file not found' using errcode = '22023';
    end if;
    perform private.check_media_thumb('component-media', p_path, p_thumb, auth.uid());
  elsif p_thumb is not null then
    raise exception 'thumbnail without image' using errcode = '22023';
  end if;

  if v_old.image_path is not null and v_old.image_path is distinct from p_path then
    v_paths := v_paths || v_old.image_path;
  end if;
  if v_old.image_thumb_path is not null and v_old.image_thumb_path is distinct from p_thumb then
    v_paths := v_paths || v_old.image_thumb_path;
  end if;

  update public.components set image_path = p_path, image_thumb_path = p_thumb where id = p_id;
  return jsonb_build_object('bucket', 'component-media', 'paths', to_jsonb(v_paths));
end $$;

revoke all on function public.set_component_image(uuid, text, text) from public, anon;
grant execute on function public.set_component_image(uuid, text, text) to authenticated;
