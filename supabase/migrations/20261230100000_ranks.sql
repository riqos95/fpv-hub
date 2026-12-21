-- Rangi za aktywność (ozdoba, bez żadnych uprawnień: role są osobno w user_roles).
--   * profiles.points: publiczne, liczone wyłącznie przez bazę (użytkownik nie ma prawa zapisu tej kolumny).
--   * Punkty liczymy zawsze od nowa z istniejących treści, więc usunięte i ukryte treści same tracą punkty.
--   * Dzienne limity (doba w Polsce) sprawiają, że spam się nie opłaca. Loty nie dają punktów (bezpieczeństwo).
-- Wartości i progi są też w packages/core/src/constants/ranks.ts (zgodność sprawdza ranks.api.test.ts).

alter table public.profiles add column points integer not null default 0 check (points >= 0);

create function private.rank_level(p_points integer)
returns smallint
language sql immutable set search_path = ''
as $$
  select count(*)::smallint
    from unnest(array[20, 60, 150, 300, 600, 1000, 2000, 4000, 8000]) as t(threshold)
   where p_points >= t.threshold
$$;
revoke all on function private.rank_level(integer) from public, anon, authenticated;

create function private.activity_points(p_user uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  with own as (
    select published_at as at, 5 as pts from public.posts
     where author_id = p_user and published_at is not null and hidden_at is null
    union all
    select created_at, 2 from public.comments where author_id = p_user and hidden_at is null
    union all
    -- Kopia cudzego builda nie daje punktów.
    select published_at, 15 from public.builds
     where author_id = p_user and published_at is not null and hidden_at is null and not is_demo and copied_from is null
    union all
    select created_at, 10 from public.spots where author_id = p_user and hidden_at is null
  ), received as (
    select r.created_at as at, 3 as pts
      from public.reactions r join public.posts p on p.id = r.post_id
     where p.author_id = p_user and p.published_at is not null and p.hidden_at is null and r.user_id <> p_user
    union all
    select r.created_at, 3
      from public.reactions r join public.comments c on c.id = r.comment_id
     where c.author_id = p_user and c.hidden_at is null and r.user_id <> p_user
    union all
    select r.created_at, 5
      from public.build_ratings r join public.builds b on b.id = r.build_id
     where b.author_id = p_user and b.published_at is not null and b.hidden_at is null and r.user_id <> p_user and r.rating >= 4
  ), days as (
    select least(sum(pts), 50) as pts from own group by (at at time zone 'Europe/Warsaw')::date
    union all
    select least(sum(pts), 60) from received group by (at at time zone 'Europe/Warsaw')::date
  )
  select coalesce(sum(pts), 0)::integer from days
$$;
revoke all on function private.activity_points(uuid) from public, anon, authenticated;

alter table public.notifications drop constraint notifications_detail_check;
alter table public.notifications add constraint notifications_detail_check
  check (detail is null or detail in ('post', 'comment', 'build', 'review', 'spot', 'profile') or detail ~ '^rank_[1-9]$');
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('follow', 'comment', 'reply', 'reaction', 'moderation', 'rating', 'removed',
                  'component_approved', 'component_rejected', 'rank'));

create function private.refresh_points(p_user uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old integer;
  v_new integer;
  v_detail text;
begin
  if p_user is null then return; end if;
  -- Najpierw blokada, potem liczenie: równoległe reakcje nie nadpiszą się starym wynikiem.
  select points into v_old from public.profiles where id = p_user for no key update;
  if not found then return; end if;
  v_new := private.activity_points(p_user);
  if v_new = v_old then return; end if;
  update public.profiles set points = v_new where id = p_user;
  if private.rank_level(v_new) > private.rank_level(v_old) then
    v_detail := 'rank_' || private.rank_level(v_new);
    -- Każdy awans ogłaszamy raz (spadek i ponowny awans nie wysyła go drugi raz).
    if not exists (select 1 from public.notifications where recipient_id = p_user and type = 'rank' and detail = v_detail) then
      insert into public.notifications (recipient_id, type, detail) values (p_user, 'rank', v_detail);
    end if;
  end if;
end $$;
revoke all on function private.refresh_points(uuid) from public, anon, authenticated;

create function private.content_points()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.refresh_points(case when tg_op = 'DELETE' then old.author_id else new.author_id end);
  return null;
end $$;
revoke all on function private.content_points() from public, anon, authenticated;

create trigger posts_points_ins after insert on public.posts for each row when (new.published_at is not null) execute function private.content_points();
create trigger posts_points_upd after update on public.posts for each row
  when (old.published_at is distinct from new.published_at or old.hidden_at is distinct from new.hidden_at) execute function private.content_points();
create trigger posts_points_del after delete on public.posts for each row execute function private.content_points();
create trigger builds_points_ins after insert on public.builds for each row when (new.published_at is not null) execute function private.content_points();
create trigger builds_points_upd after update on public.builds for each row
  when (old.published_at is distinct from new.published_at or old.hidden_at is distinct from new.hidden_at) execute function private.content_points();
create trigger builds_points_del after delete on public.builds for each row execute function private.content_points();
create trigger comments_points_ins after insert or delete on public.comments for each row execute function private.content_points();
create trigger comments_points_upd after update on public.comments for each row
  when (old.hidden_at is distinct from new.hidden_at) execute function private.content_points();
create trigger spots_points_ins after insert or delete on public.spots for each row execute function private.content_points();
create trigger spots_points_upd after update on public.spots for each row
  when (old.hidden_at is distinct from new.hidden_at) execute function private.content_points();

create function private.reaction_points()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v public.reactions := coalesce(new, old);
begin
  perform private.refresh_points(coalesce(
    (select author_id from public.posts where id = v.post_id),
    (select author_id from public.comments where id = v.comment_id)));
  return null;
end $$;
revoke all on function private.reaction_points() from public, anon, authenticated;
create trigger reactions_points after insert or delete on public.reactions for each row execute function private.reaction_points();

create function private.rating_points()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.refresh_points((select author_id from public.builds where id = coalesce(new.build_id, old.build_id)));
  return null;
end $$;
revoke all on function private.rating_points() from public, anon, authenticated;
create trigger build_ratings_points after insert or update or delete on public.build_ratings for each row execute function private.rating_points();

-- Powiadomienie na telefon także o awansie.
drop trigger notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row when (new.type in ('comment', 'reply', 'follow', 'rank'))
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
                 when n.type = 'follow' and v_actor.username is not null then '/u/' || v_actor.username
                 when n.post_id is not null then '/community/post/' || n.post_id
                 when n.build_id is not null then '/builds/' || n.build_id
                 when v_slug is not null then '/knowledge/' || v_slug
                 when n.spot_id is not null then '/spots/' || n.spot_id
                 else '/community/notifications' end,
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'locale', s.locale))
        from public.push_subscriptions s where s.user_id = v_user), '[]'::jsonb));
end $$;

-- Punkty za to, co już jest w aplikacji (bez powiadomień).
update public.profiles p set points = private.activity_points(p.id) where private.activity_points(p.id) > 0;
