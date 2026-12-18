-- =============================================================================
-- Części wpisane ręcznie w buildzie rozbudowują bazę części.
--   * RPC add_build_component(slot, producent, nazwa): znajduje istniejącą zatwierdzoną
--     część (ta sama kategoria, producent i nazwa bez względu na wielkość liter i spacje)
--     albo dodaje nową — od razu publiczną (status approved), ale niezweryfikowaną
--     i oznaczoną from_build = true. Bez ceny, zdjęcia i specyfikacji (nie wymyślamy danych).
--   * Limit: 30 nowych części z buildów na dobę na użytkownika (P0429); zablokowani — 42501.
--   * Usunięcie części z bazy nie psuje buildów: ich pozycje wracają do nazwy tekstowej.
--   * mod_delete_build_component: moderator (MFA) usuwa niezweryfikowaną część z buildu;
--     owner — dowolną. Wpis w audit logu.
-- =============================================================================

alter table public.components add column from_build boolean not null default false;
create index components_from_build_idx on public.components (created_at desc) where from_build and not verified;

-- Etykieta do porównań: małe litery, pojedyncze spacje.
create function private.norm_label(p text)
returns text
language sql immutable set search_path = ''
as $$ select lower(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g')) $$;

create index components_label_idx
  on public.components (category_id, private.norm_label(manufacturer), private.norm_label(name));

-- Trigger wstawiania: gałąź dla części z buildu (flaga transakcyjna ustawiana tylko w funkcji poniżej).
create or replace function private.components_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  new.manufacturer := btrim(new.manufacturer);
  new.reviewed_by := null;
  new.reviewed_at := null;
  new.rejection_reason := null;

  if coalesce(current_setting('fpv.component_from_build', true), '') = 'on' then
    new.status := 'approved';
    new.from_build := true;
    new.verified := false;
    new.is_demo := false;
    new.image_path := null;
    new.image_thumb_path := null;
    new.price_pln := null;
    new.source_url := null;
    new.specs := '{}'::jsonb;
    new.description := null;
    new.compatibility := null;
    return new;
  end if;
  new.from_build := false;

  if auth.uid() is null then
    -- Migracje i seed (bez sesji użytkownika): status taki, jak podano.
    return new;
  end if;

  if private.is_owner_mfa() then
    new.status := 'approved';
    return new;
  end if;

  -- Zgłoszenie użytkownika: zawsze oczekuje na moderację, bez flag katalogu.
  new.status := 'pending';
  new.verified := false;
  new.is_demo := false;
  new.image_path := null;
  new.price_pln := null;
  new.created_by := auth.uid();

  perform private.enforce_rate_limit(
    (select count(*) from public.components
      where created_by = auth.uid() and not from_build and created_at > now() - interval '1 day'),
    10);
  perform private.enforce_rate_limit(
    (select count(*) from public.components
      where created_by = auth.uid() and status = 'pending'),
    20);
  return new;
end $$;
revoke all on function private.components_before_insert() from public;

-- Miejsce w buildzie → kategoria bazy części.
create function private.slot_category_slug(p_slot text)
returns text
language sql immutable set search_path = ''
as $$
  select case p_slot
    when 'frame' then 'frames' when 'fc' then 'flight-controllers' when 'esc' then 'esc'
    when 'motors' then 'motors' when 'props' then 'props' when 'camera' then 'cameras'
    when 'vtx' then 'vtx' when 'receiver' then 'receivers' when 'antenna' then 'antennas'
    when 'gps' then 'gps' when 'battery' then 'batteries' when 'other' then 'accessories'
  end
$$;

-- Znajdź albo dodaj część z buildu. p_actor: autor buildu (created_by i limit).
create function private.find_or_create_build_component(p_slot text, p_manufacturer text, p_name text, p_actor uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_slug text := private.slot_category_slug(p_slot);
  v_cat  uuid;
  v_m    text := btrim(regexp_replace(coalesce(p_manufacturer, ''), '\s+', ' ', 'g'));
  v_n    text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_id   uuid;
begin
  -- „GEPRC Tern-LR40” + producent „GEPRC” → nazwa „Tern-LR40” (jak w katalogu).
  if v_m <> '' and lower(v_n) like private.norm_label(v_m) || ' %' then
    v_n := btrim(substr(v_n, char_length(v_m) + 2));
  end if;
  if char_length(v_m) not between 1 and 80 or char_length(v_n) not between 1 and 120 then
    raise exception 'manufacturer 1-80 and name 1-120 characters' using errcode = '22023';
  end if;
  select id into v_cat from public.component_categories where slug = v_slug and is_active;
  if v_cat is null then
    raise exception 'unknown slot' using errcode = '22023';
  end if;

  -- Dwa równoległe zapisy tej samej części nie tworzą duplikatu.
  perform pg_advisory_xact_lock(hashtextextended(v_cat::text || '|' || private.norm_label(v_m) || '|' || private.norm_label(v_n), 0));

  select id into v_id from public.components
   where category_id = v_cat and status = 'approved'
     and private.norm_label(manufacturer) = private.norm_label(v_m)
     and private.norm_label(name) = private.norm_label(v_n)
   order by verified desc, created_at
   limit 1;
  if v_id is not null then
    return v_id;
  end if;

  if p_actor is not null then
    perform private.enforce_rate_limit(
      (select count(*) from public.components
        where created_by = p_actor and from_build and created_at > now() - interval '1 day'),
      30);
  end if;

  perform set_config('fpv.component_from_build', 'on', true);
  insert into public.components (category_id, name, manufacturer, created_by)
  values (v_cat, v_n, v_m, p_actor)
  returning id into v_id;
  perform set_config('fpv.component_from_build', '', true);
  return v_id;
end $$;
revoke all on function private.find_or_create_build_component(text, text, text, uuid) from public, anon, authenticated;

create function public.add_build_component(p_slot text, p_manufacturer text, p_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not private.can_write() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return private.find_or_create_build_component(p_slot, p_manufacturer, p_name, auth.uid());
end $$;
revoke all on function public.add_build_component(text, text, text) from public, anon;
grant execute on function public.add_build_component(text, text, text) to authenticated;

-- Usunięcie części z bazy: pozycje buildów wracają do nazwy tekstowej (inaczej
-- ON DELETE SET NULL naruszyłby warunek „część z bazy albo nazwa”).
create function private.components_before_delete()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.build_components
     set custom_name = left(old.manufacturer || ' ' || old.name, 120),
         component_id = null
   where component_id = old.id;
  return old;
end $$;
revoke all on function private.components_before_delete() from public;

create trigger components_before_delete
  before delete on public.components
  for each row execute function private.components_before_delete();

-- -----------------------------------------------------------------------------
-- mod_delete_build_component: usunięcie części dodanej z buildu (spam, błędna nazwa).
-- -----------------------------------------------------------------------------
create function public.mod_delete_build_component(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.components;
begin
  perform private.require_staff_mfa(false);
  select * into v_old from public.components where id = p_id for update;
  if not found then
    raise exception 'component not found' using errcode = 'P0002';
  end if;
  if not private.is_owner() and not (v_old.from_build and not v_old.verified) then
    raise exception 'only unverified parts from builds' using errcode = '42501';
  end if;
  delete from public.components where id = p_id;
  perform private.write_audit('component.delete_build_part', 'components', p_id::text,
    jsonb_build_object('name', v_old.name, 'manufacturer', v_old.manufacturer, 'created_by', v_old.created_by), null);
end $$;
revoke all on function public.mod_delete_build_component(uuid) from public, anon;
grant execute on function public.mod_delete_build_component(uuid) to authenticated;
