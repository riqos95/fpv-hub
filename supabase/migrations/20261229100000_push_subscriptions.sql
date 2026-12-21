-- Powiadomienia na telefon (Web Push).
--   * push_subscriptions: urządzenia, na których użytkownik włączył powiadomienia (tylko własne, RLS).
--   * Nowy wpis w notifications (komentarz, odpowiedź, obserwowanie) → pg_net wywołuje Edge Function `push`,
--     która szyfruje i wysyła powiadomienie do Google / Apple / Mozilli / Microsoftu.
--   * Adres funkcji i sekret wywołania są w Vault (push_function_url, push_hook_secret; ustawia je
--     scripts/push-setup.mjs). Bez nich — albo przy każdym błędzie — zapis komentarza działa normalnie.

do $$
begin
  -- Lokalne testy (czysty PostgreSQL) nie mają pg_net.
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end $$;

create table public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  -- Tylko znane serwery push: funkcja wysyła żądania pod ten adres (ochrona przed SSRF).
  endpoint     text not null unique check (
                 char_length(endpoint) <= 1000 and
                 endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)/[^\s]+$'),
  p256dh       text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth         text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  locale       text not null default 'pl' check (locale in ('pl', 'en')),
  last_test_at timestamptz,
  created_at   timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
create policy "push_subscriptions: owner reads"
  on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "push_subscriptions: owner deletes"
  on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));

-- Zapis tylko przez RPC: to samo urządzenie może przejść na inne konto (wtedy stary wpis znika),
-- maks. 10 urządzeń na osobę (najstarsze wypadają).
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_locale text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, locale)
  values (v_user, p_endpoint, p_p256dh, p_auth, p_locale)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, locale = excluded.locale;
  delete from public.push_subscriptions s
   where s.user_id = v_user and s.endpoint <> p_endpoint
     and s.id not in (
       select x.id from public.push_subscriptions x
        where x.user_id = v_user and x.endpoint <> p_endpoint
        order by x.created_at desc limit 9);
end $$;
revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- Wywołanie Edge Function. Nigdy nie przerywa transakcji, która je uruchomiła.
create function private.call_push_function(p_body jsonb)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  execute $q$ select
      (select decrypted_secret from vault.decrypted_secrets where name = 'push_function_url'),
      (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret') $q$
    into v_url, v_secret;
  if v_url is null or v_secret is null then
    return false;
  end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 10000)'
    using v_url, p_body, jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret);
  return true;
exception when others then
  return false;
end $$;
revoke all on function private.call_push_function(jsonb) from public, anon, authenticated;

create function private.notifications_push()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.push_subscriptions s where s.user_id = new.recipient_id) then
    perform private.call_push_function(jsonb_build_object('notification', new.id));
  end if;
  return null;
end $$;
revoke all on function private.notifications_push() from public, anon, authenticated;

-- Reakcje i oceny zostają tylko w aplikacji (na telefonie byłyby zbyt częste).
create trigger notifications_push after insert on public.notifications
  for each row when (new.type in ('comment', 'reply', 'follow'))
  execute function private.notifications_push();

-- „Wyślij próbne powiadomienie” na własne urządzenia; najwyżej raz na 30 s.
create function public.send_test_push()
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from public.push_subscriptions where user_id = v_user) then
    return false;
  end if;
  if exists (select 1 from public.push_subscriptions where user_id = v_user and last_test_at > now() - interval '30 seconds') then
    raise exception 'rate_limited' using errcode = 'P0429';
  end if;
  update public.push_subscriptions set last_test_at = now() where user_id = v_user;
  return private.call_push_function(jsonb_build_object('test_user', v_user));
end $$;
revoke all on function public.send_test_push() from public, anon;
grant execute on function public.send_test_push() to authenticated;

-- Dwie funkcje tylko dla Edge Function (service_role): co i dokąd wysłać oraz sprzątanie nieaktualnych urządzeń.
create function public.push_payload(p_notification bigint default null, p_test_user uuid default null)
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
  end if;
  return jsonb_build_object(
    'type', case when p_notification is null then 'test'
                 when n.type = 'comment' and n.build_id is not null then 'commentBuild'
                 when n.type = 'comment' and n.article_id is not null then 'commentArticle'
                 when n.type = 'comment' and n.spot_id is not null then 'commentSpot'
                 else n.type end,
    'actor', coalesce(v_actor.display_name, v_actor.username),
    'snippet', v_snippet,
    'path', case when n.type = 'follow' and v_actor.username is not null then '/u/' || v_actor.username
                 when n.post_id is not null then '/community/post/' || n.post_id
                 when n.build_id is not null then '/builds/' || n.build_id
                 when v_slug is not null then '/knowledge/' || v_slug
                 when n.spot_id is not null then '/spots/' || n.spot_id
                 else '/community/notifications' end,
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'locale', s.locale))
        from public.push_subscriptions s where s.user_id = v_user), '[]'::jsonb));
end $$;
revoke all on function public.push_payload(bigint, uuid) from public, anon, authenticated;
grant execute on function public.push_payload(bigint, uuid) to service_role;

create function public.push_forget(p_ids uuid[])
returns void
language sql security definer set search_path = ''
as $$ delete from public.push_subscriptions where id = any (p_ids) $$;
revoke all on function public.push_forget(uuid[]) from public, anon, authenticated;
grant execute on function public.push_forget(uuid[]) to service_role;
