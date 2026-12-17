-- =============================================================================
-- Uwagi od użytkowników („Zgłoś uwagę”).
--   * Wysłać może każdy (także bez konta): tylko rodzaj, treść i ścieżka strony.
--     Autor (user_id), status i pola obsługi ustawia trigger – klient ich nie wybiera.
--   * Limity: zalogowany 10 uwag na dobę; wszyscy niezalogowani razem 30 na godzinę
--     (bez IP w bazie – prosty bezpiecznik przeciw zalewowi). Zablokowani nie wysyłają.
--   * Czyta i obsługuje wyłącznie staff z MFA (RPC z wpisem w admin_audit_log).
--     Zwykli użytkownicy nie odczytują nawet własnych uwag (brak potrzeby, mniej danych).
-- =============================================================================

create table public.feedback (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users (id) on delete set null,
  kind       text not null check (kind in ('idea', 'bug', 'other')),
  body       text not null check (char_length(btrim(body)) between 5 and 2000),
  page_path  text check (page_path is null or (char_length(page_path) <= 200 and page_path ~ '^/[A-Za-z0-9/_.~%-]*$')),
  status     text not null default 'new' check (status in ('new', 'done')),
  handled_by uuid references auth.users (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);

create index feedback_status_idx on public.feedback (status, created_at desc);
create index feedback_user_idx on public.feedback (user_id, created_at desc) where user_id is not null;
create index feedback_anon_idx on public.feedback (created_at desc) where user_id is null;

alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant insert (kind, body, page_path) on public.feedback to anon, authenticated;
grant select on public.feedback to authenticated;

create policy "feedback: anyone sends"
  on public.feedback for insert to anon, authenticated
  with check ((select auth.uid()) is null or (select private.can_write()));

create policy "feedback: staff with MFA reads"
  on public.feedback for select to authenticated
  using ((select private.is_staff_mfa()));

create function private.feedback_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.id := gen_random_uuid();
  new.user_id := auth.uid();
  new.body := btrim(new.body);
  new.status := 'new';
  new.handled_by := null;
  new.handled_at := null;
  new.created_at := now();
  if new.user_id is not null then
    perform private.enforce_rate_limit(
      (select count(*) from public.feedback f where f.user_id = new.user_id and f.created_at > now() - interval '1 day'), 10);
  else
    perform private.enforce_rate_limit(
      (select count(*) from public.feedback f where f.user_id is null and f.created_at > now() - interval '1 hour'), 30);
  end if;
  return new;
end $$;

revoke all on function private.feedback_before_insert() from public;

create trigger feedback_before_insert
  before insert on public.feedback
  for each row execute function private.feedback_before_insert();

-- -----------------------------------------------------------------------------
-- mod_set_feedback_status: oznaczenie uwagi jako załatwionej (albo z powrotem nowej).
-- -----------------------------------------------------------------------------
create function public.mod_set_feedback_status(p_id uuid, p_done boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.feedback;
begin
  perform private.require_staff_mfa(false);
  if p_done is null then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  select * into v_old from public.feedback where id = p_id for update;
  if not found then
    raise exception 'feedback not found' using errcode = 'P0002';
  end if;
  update public.feedback
     set status = case when p_done then 'done' else 'new' end,
         handled_by = case when p_done then auth.uid() end,
         handled_at = case when p_done then now() end
   where id = p_id;
  perform private.write_audit(
    case when p_done then 'feedback.done' else 'feedback.reopen' end,
    'feedback', p_id::text,
    jsonb_build_object('status', v_old.status),
    jsonb_build_object('status', case when p_done then 'done' else 'new' end));
end $$;

-- -----------------------------------------------------------------------------
-- mod_delete_feedback: usunięcie uwagi (np. spam). W audycie zostaje rodzaj i początek treści.
-- -----------------------------------------------------------------------------
create function public.mod_delete_feedback(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.feedback;
begin
  perform private.require_staff_mfa(false);
  delete from public.feedback where id = p_id returning * into v_old;
  if not found then
    raise exception 'feedback not found' using errcode = 'P0002';
  end if;
  perform private.write_audit('feedback.delete', 'feedback', p_id::text,
    jsonb_build_object('kind', v_old.kind, 'status', v_old.status, 'body', left(v_old.body, 200)), null);
end $$;

revoke all on function public.mod_set_feedback_status(uuid, boolean) from public, anon;
revoke all on function public.mod_delete_feedback(uuid) from public, anon;
grant execute on function public.mod_set_feedback_status(uuid, boolean) to authenticated;
grant execute on function public.mod_delete_feedback(uuid) to authenticated;
