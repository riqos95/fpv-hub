-- =============================================================================
-- Prawdziwa baza części: źródło danych, zgłoszenia od użytkowników, moderacja.
--   * components.source_url — link do strony producenta/oficjalnej specyfikacji (https).
--   * components.status — pending (zgłoszenie) / approved (publiczne) / rejected.
--   * Zalogowany, niezablokowany użytkownik może zgłosić część (zawsze jako pending,
--     z linkiem do źródła); maks. 10 zgłoszeń na dobę i 20 oczekujących naraz (P0429).
--   * Publicznie widoczne są tylko części zatwierdzone; autor widzi własne zgłoszenia,
--     staff — wszystkie. Autor może usunąć własne niezatwierdzone zgłoszenie.
--   * Zatwierdza/odrzuca moderator lub owner z MFA przez RPC mod_review_component
--     (wpis w admin_audit_log + powiadomienie autora).
--   * Opinie i części buildów mogą wskazywać tylko zatwierdzone części.
-- =============================================================================

-- Istniejące wiersze (katalog ownera) są zatwierdzone; nowe domyślnie czekają.
alter table public.components
  add column source_url text
    check (source_url is null or (char_length(source_url) <= 500 and source_url ~ '^https://[^[:space:]]+$')),
  add column status text not null default 'approved'
    check (status in ('pending', 'approved', 'rejected')),
  add column rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 500),
  add column reviewed_by uuid references auth.users (id) on delete set null,
  add column reviewed_at timestamptz;
alter table public.components alter column status set default 'pending';

create index components_status_idx on public.components (status, created_at desc);
create index components_created_by_idx on public.components (created_by) where created_by is not null;

-- Kolumny zapisywane przez klienta (status i pola recenzji tylko przez trigger/RPC).
revoke insert, update on public.components from authenticated;
grant insert (id, category_id, name, manufacturer, image_path, specs, price_pln, description, compatibility, is_demo, verified, source_url)
  on public.components to authenticated;
grant update (category_id, name, manufacturer, image_path, specs, price_pln, description, compatibility, is_demo, verified, source_url)
  on public.components to authenticated;

drop policy "components: public read" on public.components;
create policy "components: read approved, own and staff"
  on public.components for select to anon, authenticated
  using (
    status = 'approved'
    or (created_by is not null and created_by = (select auth.uid()))
    or (select private.is_staff())
  );

create policy "components: users submit pending"
  on public.components for insert to authenticated
  with check (
    (select private.can_write())
    and created_by = (select auth.uid())
    and status = 'pending'
    and verified = false
    and is_demo = false
    and source_url is not null
  );

create policy "components: submitter deletes own unapproved"
  on public.components for delete to authenticated
  using (created_by = (select auth.uid()) and status <> 'approved');

-- Normalizacja i limity zgłoszeń.
create function private.components_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  new.manufacturer := btrim(new.manufacturer);
  new.reviewed_by := null;
  new.reviewed_at := null;
  new.rejection_reason := null;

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
      where created_by = auth.uid() and created_at > now() - interval '1 day'),
    10);
  perform private.enforce_rate_limit(
    (select count(*) from public.components
      where created_by = auth.uid() and status = 'pending'),
    20);
  return new;
end $$;
revoke all on function private.components_before_insert() from public;

create trigger components_before_insert
  before insert on public.components
  for each row execute function private.components_before_insert();

-- Opinie i części buildów: tylko zatwierdzone części z bazy.
create function private.require_approved_component()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.component_id is not null and not exists (
    select 1 from public.components where id = new.component_id and status = 'approved'
  ) then
    raise exception 'component not approved' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.require_approved_component() from public;

create trigger component_reviews_require_approved
  before insert on public.component_reviews
  for each row execute function private.require_approved_component();
create trigger build_components_require_approved
  before insert or update of component_id on public.build_components
  for each row execute function private.require_approved_component();

-- -----------------------------------------------------------------------------
-- Powiadomienia o wyniku moderacji zgłoszenia.
-- -----------------------------------------------------------------------------
alter table public.notifications add column component_id uuid references public.components (id) on delete cascade;
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('follow', 'comment', 'reply', 'reaction', 'moderation', 'rating', 'removed',
                  'component_approved', 'component_rejected'));

-- -----------------------------------------------------------------------------
-- mod_review_component: zatwierdzenie lub odrzucenie zgłoszenia (staff z MFA).
-- Odrzucenie wymaga powodu (3–500 znaków). Moderator nie rozpatruje własnych zgłoszeń.
-- -----------------------------------------------------------------------------
create function public.mod_review_component(p_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old    public.components;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform private.require_staff_mfa(false);
  if p_approve is null then
    raise exception 'decision required' using errcode = '22023';
  end if;
  if not p_approve and (v_reason is null or char_length(v_reason) not between 3 and 500) then
    raise exception 'reason must be 3-500 characters' using errcode = '22023';
  end if;
  if v_reason is not null and char_length(v_reason) > 500 then
    raise exception 'reason must be 3-500 characters' using errcode = '22023';
  end if;

  select * into v_old from public.components where id = p_id for update;
  if v_old.id is null then
    raise exception 'component not found' using errcode = '22023';
  end if;
  if v_old.status <> 'pending' then
    raise exception 'component already reviewed' using errcode = '22023';
  end if;
  if not private.is_owner() and v_old.created_by = auth.uid() then
    raise exception 'cannot review own submission' using errcode = '42501';
  end if;

  update public.components
    set status = case when p_approve then 'approved' else 'rejected' end,
        rejection_reason = case when p_approve then null else v_reason end,
        reviewed_by = auth.uid(),
        reviewed_at = now()
    where id = p_id;

  perform private.write_audit(
    case when p_approve then 'component.approve' else 'component.reject' end,
    'components', p_id::text,
    jsonb_build_object('status', v_old.status, 'name', v_old.name, 'manufacturer', v_old.manufacturer,
                       'created_by', v_old.created_by),
    jsonb_build_object('status', case when p_approve then 'approved' else 'rejected' end, 'reason', v_reason)
  );

  if v_old.created_by is not null and v_old.created_by <> auth.uid()
     and exists (select 1 from public.profiles where id = v_old.created_by) then
    insert into public.notifications (recipient_id, actor_id, type, component_id)
    values (v_old.created_by, null,
            case when p_approve then 'component_approved' else 'component_rejected' end, p_id);
  end if;
end $$;

revoke all on function public.mod_review_component(uuid, boolean, text) from public, anon;
grant execute on function public.mod_review_component(uuid, boolean, text) to authenticated;
