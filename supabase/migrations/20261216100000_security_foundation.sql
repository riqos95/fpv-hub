-- =============================================================================
-- FPV HUB: fundament bezpieczeństwa
--   * schemat `private` (niewystawiony przez API) z funkcjami pomocniczymi
--   * role w osobnej tabeli `user_roles` (bez zapisu przez użytkowników)
--   * `admin_audit_log` tylko do dopisywania
--   * `profiles` (publiczne profile) tworzone triggerem przy rejestracji
--   * `account_bans` (blokady kont)
--   * operacje administracyjne jako funkcje RPC z wymogiem MFA (aal2)
--   * bootstrap i odzyskiwanie ownera wyłącznie przez service_role
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create type public.app_role as enum ('owner', 'moderator');

-- -----------------------------------------------------------------------------
-- user_roles: tylko role podwyższone. Brak wpisu = zwykły użytkownik.
-- -----------------------------------------------------------------------------
create table public.user_roles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       public.app_role not null,
  granted_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz not null default now()
);
comment on table public.user_roles is 'Role podwyższone. Zapis wyłącznie przez funkcje admina/service_role.';

-- Dokładnie jeden owner w systemie.
create unique index user_roles_single_owner on public.user_roles ((true)) where role = 'owner';

alter table public.user_roles enable row level security;
revoke all on public.user_roles from anon, authenticated;
grant select on public.user_roles to authenticated;

-- -----------------------------------------------------------------------------
-- account_bans: blokady kont (zapis tylko przez funkcje admina).
-- -----------------------------------------------------------------------------
create table public.account_bans (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  reason     text not null check (char_length(reason) between 3 and 500),
  banned_by  uuid references auth.users (id) on delete set null,
  banned_at  timestamptz not null default now(),
  expires_at timestamptz
);
alter table public.account_bans enable row level security;
revoke all on public.account_bans from anon, authenticated;
grant select on public.account_bans to authenticated;

-- -----------------------------------------------------------------------------
-- Funkcje pomocnicze (SECURITY DEFINER, pusty search_path).
-- -----------------------------------------------------------------------------
create function private.role_of(uid uuid)
returns public.app_role
language sql stable security definer set search_path = ''
as $$ select role from public.user_roles where user_id = uid $$;

create function private.is_owner(uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(private.role_of(uid) = 'owner', false) $$;

create function private.is_staff(uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = ''
as $$ select private.role_of(uid) is not null $$;

-- Sesja potwierdzona drugim składnikiem (TOTP).
create function private.is_aal2()
returns boolean
language sql stable set search_path = ''
as $$ select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' $$;

create function private.is_banned(uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.account_bans b
    where b.user_id = uid and (b.expires_at is null or b.expires_at > now())
  )
$$;

-- Flaga transakcyjna ustawiana wyłącznie przez funkcje bootstrap/recovery ownera.
create function private.owner_change_allowed()
returns boolean
language sql stable set search_path = ''
as $$ select coalesce(current_setting('fpv.allow_owner_change', true), '') = 'on' $$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- admin_audit_log: tylko do dopisywania, odczyt wyłącznie owner z MFA.
-- -----------------------------------------------------------------------------
create table public.admin_audit_log (
  id           bigint generated always as identity primary key,
  actor_id     uuid,          -- celowo bez FK: usunięcie konta nie zmienia historii
  actor_role   text,
  action       text not null,
  target_table text,
  target_id    text,
  old_data     jsonb,
  new_data     jsonb,
  created_at   timestamptz not null default now()
);
create index admin_audit_log_created_at_idx on public.admin_audit_log (created_at desc);
create index admin_audit_log_target_idx on public.admin_audit_log (target_table, target_id);

alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated, service_role;
grant select on public.admin_audit_log to authenticated, service_role;

create function private.forbid_audit_mutation()
returns trigger
language plpgsql set search_path = ''
as $$ begin raise exception 'admin_audit_log is append-only' using errcode = '42501'; end $$;

create trigger admin_audit_log_no_update_delete
  before update or delete on public.admin_audit_log
  for each row execute function private.forbid_audit_mutation();
create trigger admin_audit_log_no_truncate
  before truncate on public.admin_audit_log
  for each statement execute function private.forbid_audit_mutation();

create function private.write_audit(
  p_action text, p_target_table text, p_target_id text, p_old jsonb, p_new jsonb
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.admin_audit_log (actor_id, actor_role, action, target_table, target_id, old_data, new_data)
  values (
    auth.uid(),
    coalesce(auth.jwt() ->> 'role', current_user::text),
    p_action, p_target_table, p_target_id, p_old, p_new
  );
end $$;
revoke all on function private.write_audit(text, text, text, jsonb, jsonb) from public, anon, authenticated;

-- Generyczny trigger audytu: zapisuje każdą zmianę wiersza w tabelach wrażliwych.
create function private.audit_row_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_id text;
begin
  v_id := coalesce(
    to_jsonb(coalesce(new, old)) ->> 'id',
    to_jsonb(coalesce(new, old)) ->> 'user_id'
  );
  perform private.write_audit(
    lower(tg_table_name || '.' || tg_op),
    tg_table_name,
    v_id,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create trigger user_roles_audit
  after insert or update or delete on public.user_roles
  for each row execute function private.audit_row_change();
create trigger account_bans_audit
  after insert or update or delete on public.account_bans
  for each row execute function private.audit_row_change();

-- -----------------------------------------------------------------------------
-- Ochrona ownera: nikt (także funkcje admina) nie nadaje, nie zmienia i nie
-- odbiera roli owner poza bootstrap/recovery (flaga transakcyjna).
-- -----------------------------------------------------------------------------
create function private.protect_owner_role()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if private.owner_change_allowed() then
    return coalesce(new, old);
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.role = 'owner' then
    raise exception 'owner role cannot be changed or removed' using errcode = '42501';
  end if;
  if tg_op in ('INSERT', 'UPDATE') and new.role = 'owner' then
    raise exception 'owner role can only be granted by the bootstrap/recovery procedure' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

create trigger user_roles_protect_owner
  before insert or update or delete on public.user_roles
  for each row execute function private.protect_owner_role();

create function private.protect_owner_ban()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if private.is_owner(new.user_id) then
    raise exception 'owner account cannot be banned' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger account_bans_protect_owner
  before insert or update on public.account_bans
  for each row execute function private.protect_owner_ban();

-- -----------------------------------------------------------------------------
-- Polityki RLS: user_roles, account_bans, admin_audit_log
-- -----------------------------------------------------------------------------
create policy "user_roles: read own or staff"
  on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));

create policy "account_bans: read own or staff"
  on public.account_bans for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));

create policy "admin_audit_log: owner with MFA"
  on public.admin_audit_log for select to authenticated
  using ((select private.is_owner()) and (select private.is_aal2()));

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
create table public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  username         text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name     text check (char_length(display_name) <= 50),
  bio              text check (char_length(bio) <= 500),
  avatar_path      text check (avatar_path is null or avatar_path ~ ('^' || id::text || '/[A-Za-z0-9._-]{1,100}$')),
  location         text check (char_length(location) <= 80),
  experience_level text check (experience_level in ('beginner', 'intermediate', 'advanced', 'expert')),
  favorite_style   text check (favorite_style in ('freestyle', 'racing', 'cinematic', 'long_range', 'micro', 'other')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
comment on table public.profiles is 'Publiczne profile. NIE przechowuje ról ani uprawnień.';

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
-- Uprawnienia kolumnowe: id i znaczniki czasu nie są edytowalne.
grant update (username, display_name, bio, avatar_path, location, experience_level, favorite_style)
  on public.profiles to authenticated;

create policy "profiles: public read"
  on public.profiles for select to anon, authenticated
  using (true);

create policy "profiles: owner of row updates (not banned)"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) and not (select private.is_banned()))
  with check (id = (select auth.uid()));

-- Brak polityk INSERT/DELETE: profil tworzy trigger, usuwa kaskada z auth.users.

create function private.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Konto ownera nie może zostać usunięte (blokuje też kaskadę z auth.users).
create function private.protect_owner_profile()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if private.is_owner(old.id) and not private.owner_change_allowed() then
    raise exception 'owner account cannot be deleted' using errcode = '42501';
  end if;
  return old;
end $$;

create trigger profiles_protect_owner
  before delete on public.profiles
  for each row execute function private.protect_owner_profile();

-- Profil tworzony automatycznie przy rejestracji.
create function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_username text := lower(nullif(trim(new.raw_user_meta_data ->> 'username'), ''));
begin
  if v_username is null
     or v_username !~ '^[a-z0-9_]{3,24}$'
     or exists (select 1 from public.profiles p where p.username = v_username) then
    v_username := 'pilot_' || substr(replace(new.id::text, '-', ''), 1, 12);
  end if;
  insert into public.profiles (id, username) values (new.id, v_username);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- Operacje administracyjne (RPC). Każda wymaga roli i sesji aal2 (MFA).
-- -----------------------------------------------------------------------------
create function private.require_staff_mfa(p_owner_only boolean)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_owner_only and not private.is_owner() then
    raise exception 'owner role required' using errcode = '42501';
  end if;
  if not p_owner_only and not private.is_staff() then
    raise exception 'staff role required' using errcode = '42501';
  end if;
  if not private.is_aal2() then
    raise exception 'MFA (aal2) required' using errcode = '42501';
  end if;
  if private.is_banned() then
    raise exception 'account is banned' using errcode = '42501';
  end if;
end $$;

-- Nadanie/odebranie roli moderatora. Tylko owner z MFA. Nie dotyczy roli owner.
create function public.admin_set_role(p_target uuid, p_role public.app_role)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_staff_mfa(true);
  if p_target = auth.uid() then
    raise exception 'cannot change own role' using errcode = '42501';
  end if;
  if p_role = 'owner' or private.is_owner(p_target) then
    raise exception 'owner role is managed only by the bootstrap/recovery procedure' using errcode = '42501';
  end if;
  if p_role is null then
    delete from public.user_roles where user_id = p_target;
  else
    insert into public.user_roles (user_id, role, granted_by)
    values (p_target, p_role, auth.uid())
    on conflict (user_id) do update set role = excluded.role, granted_by = excluded.granted_by, granted_at = now();
  end if;
end $$;

-- Blokada konta. Owner: każdego poza sobą; moderator: tylko zwykłych użytkowników.
create function public.admin_ban_user(p_target uuid, p_reason text, p_expires_at timestamptz default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_staff_mfa(false);
  if p_target = auth.uid() then
    raise exception 'cannot ban yourself' using errcode = '42501';
  end if;
  if private.is_owner(p_target) then
    raise exception 'owner account cannot be banned' using errcode = '42501';
  end if;
  if not private.is_owner() and private.is_staff(p_target) then
    raise exception 'moderators cannot ban staff' using errcode = '42501';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'expiry must be in the future' using errcode = '22023';
  end if;
  insert into public.account_bans (user_id, reason, banned_by, expires_at)
  values (p_target, p_reason, auth.uid(), p_expires_at)
  on conflict (user_id) do update
    set reason = excluded.reason, banned_by = excluded.banned_by, banned_at = now(), expires_at = excluded.expires_at;
end $$;

create function public.admin_unban_user(p_target uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_staff_mfa(false);
  if not private.is_owner() and private.is_staff(p_target) then
    raise exception 'moderators cannot manage staff' using errcode = '42501';
  end if;
  delete from public.account_bans where user_id = p_target;
end $$;

revoke all on function public.admin_set_role(uuid, public.app_role) from public, anon;
revoke all on function public.admin_ban_user(uuid, text, timestamptz) from public, anon;
revoke all on function public.admin_unban_user(uuid) from public, anon;
grant execute on function public.admin_set_role(uuid, public.app_role) to authenticated;
grant execute on function public.admin_ban_user(uuid, text, timestamptz) to authenticated;
grant execute on function public.admin_unban_user(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Owner: bootstrap (jednorazowo) i odzyskiwanie. Wyłącznie service_role.
-- -----------------------------------------------------------------------------
create function public.bootstrap_owner(p_user uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.user_roles where role = 'owner') then
    raise exception 'owner already exists; use recover_owner' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'user % does not exist', p_user using errcode = '22023';
  end if;
  perform set_config('fpv.allow_owner_change', 'on', true);
  insert into public.user_roles (user_id, role) values (p_user, 'owner')
  on conflict (user_id) do update set role = 'owner', granted_by = null, granted_at = now();
  perform private.write_audit('owner.bootstrap', 'user_roles', p_user::text, null, jsonb_build_object('role', 'owner'));
  perform set_config('fpv.allow_owner_change', '', true);
end $$;

create function public.recover_owner(p_new_owner uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old uuid;
begin
  if not exists (select 1 from auth.users where id = p_new_owner) then
    raise exception 'user % does not exist', p_new_owner using errcode = '22023';
  end if;
  select user_id into v_old from public.user_roles where role = 'owner';
  perform set_config('fpv.allow_owner_change', 'on', true);
  delete from public.user_roles where role = 'owner';
  delete from public.account_bans where user_id = p_new_owner;
  insert into public.user_roles (user_id, role) values (p_new_owner, 'owner')
  on conflict (user_id) do update set role = 'owner', granted_by = null, granted_at = now();
  perform private.write_audit(
    'owner.recover', 'user_roles', p_new_owner::text,
    case when v_old is null then null else jsonb_build_object('previous_owner', v_old) end,
    jsonb_build_object('role', 'owner')
  );
  perform set_config('fpv.allow_owner_change', '', true);
end $$;

revoke all on function public.bootstrap_owner(uuid) from public, anon, authenticated;
revoke all on function public.recover_owner(uuid) from public, anon, authenticated;
grant execute on function public.bootstrap_owner(uuid) to service_role;
grant execute on function public.recover_owner(uuid) to service_role;

-- -----------------------------------------------------------------------------
-- Storage: awatary (publiczny odczyt, zapis tylko do własnego folderu <uid>/).
-- Limit 2 MB i tylko obrazy: oszczędność 1 GB planu Free.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "avatars: read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not (select private.is_banned())
  );

create policy "avatars: update own folder"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: delete own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
