-- =============================================================================
-- Lista kontrolna „przed lotem”: własne punkty użytkownika.
-- Punkty domyślne są w aplikacji (pliki tłumaczeń). Zaznaczenia (stan bieżącego lotu)
-- trzyma przeglądarka — w bazie są tylko trwałe, własne punkty listy.
-- Każdy widzi i zmienia wyłącznie własne punkty; maks. 40 punktów na osobę,
-- maks. 30 nowych punktów na godzinę (P0429).
-- =============================================================================

create table public.checklist_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  section    text not null check (section in ('pack', 'preflight', 'postflight')),
  label      text not null check (char_length(btrim(label)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index checklist_items_user_idx on public.checklist_items (user_id, section, created_at);

alter table public.checklist_items enable row level security;
revoke all on public.checklist_items from anon, authenticated;
grant select, delete on public.checklist_items to authenticated;
grant insert (section, label) on public.checklist_items to authenticated;
grant update (label) on public.checklist_items to authenticated;

create policy "checklist_items: own only"
  on public.checklist_items for select to authenticated
  using (user_id = (select auth.uid()));

create policy "checklist_items: insert own"
  on public.checklist_items for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.can_write()));

create policy "checklist_items: update own"
  on public.checklist_items for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select private.can_write()));

create policy "checklist_items: delete own"
  on public.checklist_items for delete to authenticated
  using (user_id = (select auth.uid()));

-- Limity: liczba punktów na osobę i tempo dodawania.
create function private.checklist_items_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.label := btrim(new.label);
  if (select count(*) from public.checklist_items where user_id = new.user_id) >= 40 then
    raise exception 'checklist_full' using errcode = 'P0413';
  end if;
  perform private.enforce_rate_limit(
    (select count(*) from public.checklist_items
      where user_id = new.user_id and created_at > now() - interval '1 hour'),
    30);
  return new;
end $$;
revoke all on function private.checklist_items_before_insert() from public;

create trigger checklist_items_before_insert
  before insert on public.checklist_items
  for each row execute function private.checklist_items_before_insert();

create function private.checklist_items_before_update()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.label := btrim(new.label);
  new.updated_at := now();
  return new;
end $$;
revoke all on function private.checklist_items_before_update() from public;

create trigger checklist_items_before_update
  before update on public.checklist_items
  for each row execute function private.checklist_items_before_update();
