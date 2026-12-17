-- =============================================================================
-- FPV HUB, Etap 7: panel admina i moderacja
--   * mod_delete_content: usuwanie treści przez moderację (staff + MFA, audyt z pełną
--     kopią wiersza, ochrona treści ownera, powiadomienie autora, zwrot ścieżek plików)
--   * mod_reset_profile: wyczyszczenie opisu/nazwy/awatara profilu łamiącego zasady
--   * powiadomienie typu 'removed' (bez celu, z rodzajem usuniętej treści)
--   * news_items: aktualności FPV na dashboard, dodawane w panelu admina
--   * storage: staff z MFA może odczytać i usunąć pliki usuniętych treści
-- Wszystkie operacje: autoryzacja w bazie (private.require_staff_mfa), wpis w audit logu.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Powiadomienie o usunięciu treści przez moderację.
-- -----------------------------------------------------------------------------
alter table public.notifications add column detail text
  check (detail is null or detail in ('post', 'comment', 'build', 'review', 'spot', 'profile'));
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('follow', 'comment', 'reply', 'reaction', 'moderation', 'rating', 'removed'));

-- -----------------------------------------------------------------------------
-- mod_delete_content: usunięcie posta, komentarza, buildu, opinii lub miejscówki.
-- Zwraca {bucket, paths[]} z plikami do usunięcia przez Storage API (SQL nie może
-- usuwać obiektów storage). Moderator nie usuwa treści ownera.
-- -----------------------------------------------------------------------------
create function public.mod_delete_content(p_type text, p_id uuid, p_reason text)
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
      select coalesce(array_agg(path), '{}') into v_paths from public.post_media where post_id = p_id;
    when 'comment' then
      select author_id, to_jsonb(c) into v_author, v_old from public.comments c where id = p_id;
    when 'build' then
      select author_id, to_jsonb(b) into v_author, v_old from public.builds b where id = p_id;
      v_bucket := 'build-media';
      select coalesce(array_agg(path), '{}') into v_paths from public.build_media where build_id = p_id;
    when 'review' then
      select author_id, to_jsonb(r) into v_author, v_old from public.component_reviews r where id = p_id;
    when 'spot' then
      select author_id, to_jsonb(s) - 'public_lat' - 'public_lng' into v_author, v_old
        from public.spots s where id = p_id;
      v_bucket := 'spot-media';
      select coalesce(array_agg(path), '{}') into v_paths from public.spot_media where spot_id = p_id;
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

revoke all on function public.mod_delete_content(text, uuid, text) from public, anon;
grant execute on function public.mod_delete_content(text, uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- mod_reset_profile: czyści nazwę wyświetlaną, opis, lokalizację i awatar.
-- Owner: każdy profil poza własnym; moderator: tylko zwykli użytkownicy.
-- Zwraca ścieżkę awatara do usunięcia przez Storage API.
-- -----------------------------------------------------------------------------
create function public.mod_reset_profile(p_user uuid, p_reason text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.profiles;
begin
  perform private.require_staff_mfa(false);
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 500 then
    raise exception 'reason must be 3-500 characters' using errcode = '22023';
  end if;
  if p_user = auth.uid() then
    raise exception 'cannot moderate own profile' using errcode = '42501';
  end if;
  if private.is_owner(p_user) then
    raise exception 'owner profile cannot be moderated' using errcode = '42501';
  end if;
  if not private.is_owner() and private.is_staff(p_user) then
    raise exception 'moderators cannot moderate staff' using errcode = '42501';
  end if;
  select * into v_old from public.profiles where id = p_user;
  if v_old.id is null then
    raise exception 'profile not found' using errcode = '22023';
  end if;

  update public.profiles
    set display_name = null, bio = null, location = null, avatar_path = null
    where id = p_user;

  perform private.write_audit(
    'profile.reset', 'profiles', p_user::text,
    jsonb_build_object('display_name', v_old.display_name, 'bio', v_old.bio,
                       'location', v_old.location, 'avatar_path', v_old.avatar_path),
    jsonb_build_object('reason', btrim(p_reason))
  );
  insert into public.notifications (recipient_id, actor_id, type, detail)
  values (p_user, null, 'removed', 'profile');

  return jsonb_build_object('bucket', 'avatars', 'paths',
    case when v_old.avatar_path is null then '[]'::jsonb else jsonb_build_array(v_old.avatar_path) end);
end $$;

revoke all on function public.mod_reset_profile(uuid, text) from public, anon;
grant execute on function public.mod_reset_profile(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Storage: staff z MFA może odczytać i usunąć pliki w bucketach treści użytkowników
-- (sprzątanie po usunięciu treści przez moderację). Wysyłanie bez zmian.
-- -----------------------------------------------------------------------------
create policy "content media: staff with MFA reads"
  on storage.objects for select to authenticated
  using (bucket_id in ('post-media', 'build-media', 'spot-media', 'avatars') and (select private.is_staff_mfa()));
create policy "content media: staff with MFA deletes"
  on storage.objects for delete to authenticated
  using (bucket_id in ('post-media', 'build-media', 'spot-media', 'avatars') and (select private.is_staff_mfa()));

-- -----------------------------------------------------------------------------
-- news_items: aktualności FPV (dashboard). Zapis: staff z MFA; moderator edytuje
-- i usuwa tylko własne wpisy, owner wszystkie. Szkice widzi tylko staff.
-- -----------------------------------------------------------------------------
create table public.news_items (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid default auth.uid() references public.profiles (id) on delete set null,
  title        text not null check (char_length(btrim(title)) between 3 and 120),
  body         text not null check (char_length(btrim(body)) between 1 and 1000),
  link_url     text check (link_url is null or (link_url ~ '^https://[^\s]+$' and char_length(link_url) <= 500)),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index news_items_published_idx on public.news_items (published_at desc) where published_at is not null;

alter table public.news_items enable row level security;
revoke all on public.news_items from anon, authenticated;
grant select on public.news_items to anon, authenticated;
grant insert (id, title, body, link_url, published_at) on public.news_items to authenticated;
grant update (title, body, link_url, published_at) on public.news_items to authenticated;
grant delete on public.news_items to authenticated;

create policy "news_items: read published"
  on public.news_items for select to anon, authenticated
  using ((published_at is not null and published_at <= now()) or (select private.is_staff()));
create policy "news_items: staff with MFA inserts"
  on public.news_items for insert to authenticated
  with check ((select private.is_staff_mfa()) and author_id = (select auth.uid()));
create policy "news_items: staff with MFA updates"
  on public.news_items for update to authenticated
  using ((select private.is_staff_mfa()) and ((select private.is_owner()) or author_id = (select auth.uid())))
  with check ((select private.is_staff_mfa()));
create policy "news_items: staff with MFA deletes"
  on public.news_items for delete to authenticated
  using ((select private.is_staff_mfa()) and ((select private.is_owner()) or author_id = (select auth.uid())));

create trigger news_items_touch_updated_at
  before update on public.news_items
  for each row execute function private.touch_updated_at();
create trigger news_items_audit
  after insert or update or delete on public.news_items
  for each row execute function private.audit_row_change();

-- -----------------------------------------------------------------------------
-- Przegląd panelu: liczniki dla staff z MFA (jedno zapytanie zamiast wielu).
-- -----------------------------------------------------------------------------
create function public.admin_overview()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_staff_mfa(false);
  return jsonb_build_object(
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'users', (select count(*) from public.profiles),
    'users_7d', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'active_bans', (select count(*) from public.account_bans where expires_at is null or expires_at > now()),
    'posts', (select count(*) from public.posts where published_at is not null),
    'builds', (select count(*) from public.builds where published_at is not null),
    'spots', (select count(*) from public.spots),
    'articles', (select count(*) from public.articles where published_at is not null),
    'components', (select count(*) from public.components),
    'hidden', (select count(*) from public.posts where hidden_at is not null)
            + (select count(*) from public.comments where hidden_at is not null)
            + (select count(*) from public.builds where hidden_at is not null)
            + (select count(*) from public.component_reviews where hidden_at is not null)
            + (select count(*) from public.spots where hidden_at is not null),
    'storage_bytes', (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects),
    'db_bytes', pg_database_size(current_database())
  );
end $$;

revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;
