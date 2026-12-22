-- Powiadomienie o nowym użytkowniku, wyłącznie dla właściciela (rola owner w user_roles).
-- Bez adresu e-mail: tylko publiczny nick. Usunięcie konta usuwa też powiadomienie (actor_id: on delete cascade).

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('follow', 'comment', 'reply', 'reaction', 'moderation', 'rating', 'removed',
                  'component_approved', 'component_rejected', 'rank', 'new_user'));

create function private.notify_owner_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Konta testów automatycznych (supabase/tests/helpers/management.ts) nie powiadamiają.
  if exists (select 1 from auth.users u where u.id = new.id and u.email like 'fpvtest-%@example.com') then
    return null;
  end if;
  -- Hamulec na masowe zakładanie kont.
  if (select count(*) from public.notifications where type = 'new_user' and created_at > now() - interval '1 hour') >= 20 then
    return null;
  end if;
  insert into public.notifications (recipient_id, actor_id, type)
  select r.user_id, new.id, 'new_user' from public.user_roles r where r.role = 'owner' and r.user_id <> new.id;
  return null;
exception when others then
  -- Powiadomienie nigdy nie może zablokować rejestracji.
  raise warning 'new user notification failed: %', sqlerrm;
  return null;
end $$;
revoke all on function private.notify_owner_new_user() from public, anon, authenticated;
create trigger profiles_notify_owner after insert on public.profiles
  for each row execute function private.notify_owner_new_user();

drop trigger notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row when (new.type in ('comment', 'reply', 'follow', 'rank', 'new_user'))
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
    if n.type = 'rank' then
      v_snippet := n.detail;
    end if;
  end if;
  return jsonb_build_object(
    'type', case when p_notification is null then 'test'
                 when n.type = 'comment' and n.build_id is not null then 'commentBuild'
                 when n.type = 'comment' and n.article_id is not null then 'commentArticle'
                 when n.type = 'comment' and n.spot_id is not null then 'commentSpot'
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
