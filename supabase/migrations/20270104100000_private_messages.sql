-- Wiadomości prywatne między użytkownikami.
--   * Czytają je wyłącznie nadawca i odbiorca (RLS); moderacja i owner nie mają do nich dostępu w aplikacji.
--   * Wysyłka tylko przez send_message: limity, blokady kont, zablokowane osoby.
--   * Zgłoszenie wiadomości przekazuje moderacji kopię tylko tej jednej wiadomości.

create table public.messages (
  id           bigint generated always as identity primary key,
  sender_id    uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body         text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at   timestamptz not null default now(),
  read_at      timestamptz,
  check (sender_id <> recipient_id)
);
create index messages_pair_idx on public.messages (least(sender_id, recipient_id), greatest(sender_id, recipient_id), id desc);
create index messages_sender_idx on public.messages (sender_id, created_at desc);
create index messages_recipient_idx on public.messages (recipient_id, id desc);
create index messages_unread_idx on public.messages (recipient_id, sender_id) where read_at is null;

alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
-- Bez read_at: nadawca nie sprawdzi, czy i kiedy wiadomość przeczytano.
grant select (id, sender_id, recipient_id, body, created_at) on public.messages to authenticated;
grant delete on public.messages to authenticated;
create policy "messages: participants read" on public.messages for select to authenticated
  using ((select auth.uid()) in (sender_id, recipient_id));
create policy "messages: sender deletes" on public.messages for delete to authenticated
  using (sender_id = (select auth.uid()));

create table public.user_blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index user_blocks_blocked_idx on public.user_blocks (blocked_id);
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;
grant select, delete on public.user_blocks to authenticated;
grant insert (blocked_id) on public.user_blocks to authenticated;
create policy "user_blocks: own read" on public.user_blocks for select to authenticated using (blocker_id = (select auth.uid()));
create policy "user_blocks: own insert" on public.user_blocks for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "user_blocks: own delete" on public.user_blocks for delete to authenticated using (blocker_id = (select auth.uid()));

-- Kto ma teraz otwartą rozmowę: wtedy nie wysyłamy powiadomienia na telefon.
create table private.message_presence (
  user_id uuid not null references public.profiles (id) on delete cascade,
  peer_id uuid not null references public.profiles (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, peer_id)
);
create index message_presence_peer_idx on private.message_presence (peer_id);
alter table private.message_presence enable row level security;
revoke all on private.message_presence from public, anon, authenticated;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('follow', 'comment', 'reply', 'reaction', 'moderation', 'rating', 'removed',
                  'component_approved', 'component_rejected', 'rank', 'new_user', 'mention', 'message'));

create function public.send_message(p_to uuid, p_body text)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_id bigint;
begin
  if v_me is null or not private.can_write() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_to is null or p_to = v_me or not exists (select 1 from public.profiles where id = p_to) then
    raise exception 'invalid recipient' using errcode = '22023';
  end if;
  if exists (select 1 from public.user_blocks b
              where (b.blocker_id = p_to and b.blocked_id = v_me) or (b.blocker_id = v_me and b.blocked_id = p_to)) then
    raise exception 'blocked' using errcode = 'P0403';
  end if;
  perform private.enforce_rate_limit(
    (select count(*) from public.messages where sender_id = v_me and created_at > now() - interval '1 minute'), 20);
  perform private.enforce_rate_limit(
    (select count(*) from public.messages where sender_id = v_me and created_at > now() - interval '1 day'), 300);
  -- Pierwsza wiadomość do nowej osoby: najwyżej 15 nowych osób na dobę (spam).
  if not exists (select 1 from public.messages m
                  where least(m.sender_id, m.recipient_id) = least(v_me, p_to)
                    and greatest(m.sender_id, m.recipient_id) = greatest(v_me, p_to)) then
    perform private.enforce_rate_limit(
      (select count(distinct m.recipient_id) from public.messages m
        where m.sender_id = v_me and m.created_at > now() - interval '1 day'
          and not exists (select 1 from public.messages e
                           where e.id < m.id and e.created_at <= now() - interval '1 day'
                             and least(e.sender_id, e.recipient_id) = least(v_me, m.recipient_id)
                             and greatest(e.sender_id, e.recipient_id) = greatest(v_me, m.recipient_id))), 15);
  end if;

  insert into public.messages (sender_id, recipient_id, body) values (v_me, p_to, btrim(p_body)) returning id into v_id;

  -- Wiersz powiadomienia służy tylko do wysyłki na telefon (jeden na nadawcę); w aplikacji liczy ikona wiadomości.
  delete from public.notifications where recipient_id = p_to and actor_id = v_me and type = 'message';
  if not exists (select 1 from private.message_presence p
                  where p.user_id = p_to and p.peer_id = v_me and p.seen_at > now() - interval '12 seconds') then
    perform private.notify(p_to, v_me, 'message', null, null, null, null, null);
  end if;
  return v_id;
end $$;
revoke all on function public.send_message(uuid, text) from public, anon;
grant execute on function public.send_message(uuid, text) to authenticated;

-- Otwarta rozmowa: nowe wiadomości po p_after; oznacza otrzymane jako przeczytane.
create function public.sync_messages(p_peer uuid, p_after bigint)
returns table (id bigint, sender_id uuid, body text, created_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_peer) then return; end if;
  update public.messages m set read_at = now() where m.recipient_id = v_me and m.sender_id = p_peer and m.read_at is null;
  delete from public.notifications n where n.recipient_id = v_me and n.actor_id = p_peer and n.type = 'message';
  insert into private.message_presence as mp (user_id, peer_id) values (v_me, p_peer)
    on conflict (user_id, peer_id) do update set seen_at = now();
  return query
    select m.id, m.sender_id, m.body, m.created_at from public.messages m
     where least(m.sender_id, m.recipient_id) = least(v_me, p_peer)
       and greatest(m.sender_id, m.recipient_id) = greatest(v_me, p_peer)
       and m.id > p_after
     order by m.id limit 100;
end $$;
revoke all on function public.sync_messages(uuid, bigint) from public, anon;
grant execute on function public.sync_messages(uuid, bigint) to authenticated;

create function public.my_conversations()
returns table (peer_id uuid, username text, display_name text, avatar_path text, last_body text, last_mine boolean, last_at timestamptz, unread integer)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.username, p.display_name, p.avatar_path, l.body, l.sender_id = auth.uid(), l.created_at,
         (select count(*)::int from public.messages u where u.recipient_id = auth.uid() and u.sender_id = p.id and u.read_at is null)
    from (
      select distinct on (x.peer) x.*
        from (select m.*, case when m.sender_id = auth.uid() then m.recipient_id else m.sender_id end as peer
                from public.messages m where m.sender_id = auth.uid() or m.recipient_id = auth.uid()) x
       order by x.peer, x.id desc
    ) l
    join public.profiles p on p.id = l.peer
   order by l.id desc
   limit 100
$$;
revoke all on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

create function public.unread_message_count()
returns integer
language sql stable security definer set search_path = ''
as $$ select count(*)::int from public.messages where recipient_id = auth.uid() and read_at is null $$;
revoke all on function public.unread_message_count() from public, anon;
grant execute on function public.unread_message_count() to authenticated;

-- Zgłoszenie otrzymanej wiadomości: zgłoszenie profilu nadawcy z kopią treści.
alter table public.reports add column evidence text check (char_length(evidence) <= 6000);
create function public.report_message(p_message bigint, p_reason text, p_details text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v public.messages;
begin
  if auth.uid() is null or not private.can_write() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v from public.messages where id = p_message and recipient_id = auth.uid();
  if not found then raise exception 'message not found' using errcode = '42501'; end if;
  insert into public.reports as r (reporter_id, target_type, profile_id, reason, details, evidence)
  values (auth.uid(), 'profile', v.sender_id, p_reason, p_details, v.body)
  on conflict (reporter_id, profile_id) where status = 'open' and profile_id is not null
  do update set evidence = left(concat_ws(E'\n---\n', r.evidence, excluded.evidence), 6000)
    where position(excluded.evidence in coalesce(r.evidence, '')) = 0;
end $$;
revoke all on function public.report_message(bigint, text, text) from public, anon;
grant execute on function public.report_message(bigint, text, text) to authenticated;

-- Powiadomienia na telefon.
drop trigger notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row when (new.type in ('comment', 'reply', 'follow', 'rank', 'new_user', 'mention', 'message'))
  execute function private.notifications_push();

create or replace function public.push_payload(p_notification bigint default null, p_test_user uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  n public.notifications;
  v_user uuid := p_test_user;
  v_actor public.profiles;
  v_slug text;
  v_snippet text;
begin
  if p_notification is not null then
    select * into n from public.notifications where id = p_notification;
    if not found then return null; end if;
    v_user := n.recipient_id;
    select * into v_actor from public.profiles where id = n.actor_id;
    select slug into v_slug from public.articles where id = n.article_id;
    select left(btrim(regexp_replace(c.body, '\s+', ' ', 'g')), 140) into v_snippet
      from public.comments c where c.id = n.comment_id and c.hidden_at is null;
    if n.type = 'mention' and n.comment_id is null then
      select left(btrim(regexp_replace(p.body, '\s+', ' ', 'g')), 140) into v_snippet
        from public.posts p where p.id = n.post_id and p.hidden_at is null and p.published_at is not null;
    end if;
    if n.type = 'rank' then
      v_snippet := n.detail;
    end if;
  end if;
  return jsonb_build_object(
    'type', case when p_notification is null then 'test'
                 when n.type = 'comment' and n.build_id is not null then 'commentBuild'
                 when n.type = 'comment' and n.article_id is not null then 'commentArticle'
                 when n.type = 'comment' and n.spot_id is not null then 'commentSpot'
                 when n.type = 'mention' and n.comment_id is not null then 'mentionComment'
                 else n.type end,
    'actor', coalesce(v_actor.display_name, v_actor.username),
    'snippet', v_snippet,
    'path', case when n.type = 'rank' then '/ranks'
                 when n.type = 'message' and v_actor.username is not null then '/messages/' || v_actor.username
                 when n.type in ('follow', 'new_user') and v_actor.username is not null then '/u/' || v_actor.username
                 when n.post_id is not null then '/community/post/' || n.post_id
                 when n.build_id is not null then '/builds/' || n.build_id
                 when v_slug is not null then '/knowledge/' || v_slug
                 when n.spot_id is not null then '/spots/' || n.spot_id
                 else '/community/notifications' end,
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'locale', s.locale))
        from public.push_subscriptions s where s.user_id = v_user), '[]'::jsonb));
end $$;
