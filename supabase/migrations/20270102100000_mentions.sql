-- Oznaczenia użytkowników (@nick) w postach i komentarzach.
-- Kolumna `mentions` trzyma nicki istniejących osób znalezione w treści. Wypełnia ją wyłącznie trigger
-- (brak GRANT na kolumnę), a interfejs linkuje tylko te nicki. Oznaczona osoba dostaje powiadomienie po publikacji.

alter table public.posts add column mentions text[] not null default '{}';
alter table public.comments add column mentions text[] not null default '{}';

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('follow', 'comment', 'reply', 'reaction', 'moderation', 'rating', 'removed',
                  'component_approved', 'component_rejected', 'rank', 'new_user', 'mention'));
create index notifications_mention_actor_idx on public.notifications (actor_id, created_at desc) where type = 'mention';

-- Istniejące nicki oznaczone w tekście (najwyżej 10, w kolejności wystąpienia). Linki, adresy e-mail
-- i ścieżki typu tiktok.com/@nick nie są oznaczeniami. Te same zasady: tokenizeText w packages/core.
create function private.mentioned_usernames(p_text text)
returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(f.username order by f.ord), '{}')
    from (
      select p.username, min(m.ord) as ord
        from regexp_matches(
               regexp_replace(lower(p_text), 'https?://[^\s<>"'']+', ' ', 'g'),
               '(?<![a-z0-9_@/])@([a-z0-9_]{3,24})(?![a-z0-9_])', 'g'
             ) with ordinality as m(hit, ord)
        join public.profiles p on p.username = m.hit[1]
       group by p.username
       order by 2
       limit 10
    ) f;
$$;
revoke all on function private.mentioned_usernames(text) from public, anon, authenticated;

create function private.set_mentions()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.mentions := private.mentioned_usernames(new.body);
  return new;
end $$;
revoke all on function private.set_mentions() from public, anon, authenticated;

create trigger posts_mentions before insert or update of body on public.posts
  for each row execute function private.set_mentions();
create trigger comments_mentions before insert or update of body on public.comments
  for each row execute function private.set_mentions();

-- Powiadomienia dla osób z listy; bez duplikatów i najwyżej 30 oznaczeń na godzinę od jednej osoby.
create function private.notify_mentions(
  p_names text[], p_actor uuid, p_post uuid, p_comment uuid, p_build uuid, p_article uuid, p_spot uuid
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_sent integer;
begin
  if coalesce(cardinality(p_names), 0) = 0 then return; end if;
  select count(*) into v_sent from public.notifications n
   where n.actor_id = p_actor and n.type = 'mention' and n.created_at > now() - interval '1 hour';
  for v_id in select p.id from public.profiles p where p.username = any (p_names) and p.id <> p_actor loop
    exit when v_sent >= 30;
    -- Autor posta lub komentarza nadrzędnego dostał już „comment” / „reply” o tym samym komentarzu.
    continue when exists (
      select 1 from public.notifications n
       where n.recipient_id = v_id
         and case when p_comment is not null then n.comment_id = p_comment and n.type in ('comment', 'reply', 'mention')
                  else n.post_id = p_post and n.comment_id is null and n.type = 'mention' end
    );
    perform private.notify(v_id, p_actor, 'mention', p_post, p_comment, p_build, p_article, p_spot);
    v_sent := v_sent + 1;
  end loop;
end $$;
revoke all on function private.notify_mentions(text[], uuid, uuid, uuid, uuid, uuid, uuid) from public, anon, authenticated;

create function private.posts_notify_mentions()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_names text[] := new.mentions;
begin
  -- Szkic (np. w trakcie wysyłki zdjęć) nikogo nie powiadamia; dopiero publikacja.
  if new.published_at is null or new.hidden_at is not null then return null; end if;
  -- Edycja opublikowanego posta: tylko nowo dopisane osoby.
  if tg_op = 'UPDATE' and old.published_at is not null then
    select array_agg(n) into v_names from unnest(new.mentions) n where n <> all (old.mentions);
  end if;
  perform private.notify_mentions(v_names, new.author_id, new.id, null, null, null, null);
  return null;
end $$;
revoke all on function private.posts_notify_mentions() from public, anon, authenticated;
create trigger posts_notify_mentions after insert or update of body, published_at on public.posts
  for each row execute function private.posts_notify_mentions();

create function private.comments_notify_mentions()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_names text[] := new.mentions;
begin
  if new.hidden_at is not null then return null; end if;
  if tg_op = 'UPDATE' then
    select array_agg(n) into v_names from unnest(new.mentions) n where n <> all (old.mentions);
  end if;
  perform private.notify_mentions(v_names, new.author_id, new.post_id, new.id, new.build_id, new.article_id, new.spot_id);
  return null;
end $$;
revoke all on function private.comments_notify_mentions() from public, anon, authenticated;
-- Nazwa alfabetycznie po comments_after_change: powiadomienia „comment” / „reply” powstają wcześniej.
create trigger comments_notify_mentions after insert or update of body on public.comments
  for each row execute function private.comments_notify_mentions();

-- Zmiana nicku lub usunięcie konta: stare oznaczenia stają się zwykłym tekstem (bez martwych linków
-- i bez wskazywania osoby, która później zajmie ten nick).
create function private.forget_mentions()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.posts set mentions = array_remove(mentions, old.username)
   where old.username = any (mentions) and author_id is distinct from old.id;
  update public.comments set mentions = array_remove(mentions, old.username)
   where old.username = any (mentions) and author_id is distinct from old.id;
  return null;
end $$;
revoke all on function private.forget_mentions() from public, anon, authenticated;
create trigger profiles_forget_mentions_rename after update of username on public.profiles
  for each row when (new.username is distinct from old.username) execute function private.forget_mentions();
create trigger profiles_forget_mentions_delete after delete on public.profiles
  for each row execute function private.forget_mentions();

-- Wcześniejsze treści: same linki, bez powiadomień (triggery powiadomień reagują na body / published_at).
update public.posts set mentions = private.mentioned_usernames(body) where body like '%@%';
update public.comments set mentions = private.mentioned_usernames(body) where body like '%@%';

-- Powiadomienia na telefon.
drop trigger notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row when (new.type in ('comment', 'reply', 'follow', 'rank', 'new_user', 'mention'))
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
