-- Zgłoszenie części: zostaje cena podana przez użytkownika (zł za sztukę). Do zatwierdzenia widzi ją tylko
-- autor i moderacja (RLS zgłoszeń), po zatwierdzeniu staje się ceną katalogową. Reszta bez zmian.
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
