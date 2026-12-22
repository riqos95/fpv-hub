-- Licznik odwiedzin: tylko liczby dzienne, widoczne wyłącznie dla ownera z MFA.
--   * Bez ciasteczek i bez zapisywania adresu IP. Żeby nie liczyć tej samej osoby kilka razy w ciągu doby, trzymamy
--     skrót (IP + przeglądarka + losowa sól dnia). Sól i skróty z poprzednich dni są kasowane, więc nie da się
--     ich odtworzyć ani połączyć odwiedzin z różnych dni.
--   * Tabele są w schemacie private (niedostępnym przez API); zapis tylko przez track_visit, odczyt przez admin_visit_stats.

create table private.visit_salts (
  day  date primary key,
  salt text not null default gen_random_uuid()::text || gen_random_uuid()::text
);
create table private.visit_seen (
  day     date not null,
  visitor bytea not null,
  views   integer not null default 1,
  primary key (day, visitor)
);
create table private.visit_days (
  day      date primary key,
  visitors integer not null default 0,
  views    integer not null default 0
);
-- source: skąd przyszła osoba (pierwsza odsłona dnia); page: odsłony działów.
create table private.visit_items (
  day   date not null,
  kind  text not null check (kind in ('source', 'page')),
  key   text not null,
  total integer not null default 0,
  primary key (day, kind, key)
);
revoke all on private.visit_salts, private.visit_seen, private.visit_days, private.visit_items from public, anon, authenticated;

create function private.visit_source(p_referrer text, p_source text, p_agent text)
returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_source = 'app' then 'app'
    when p_agent ~* 'tiktok|musical_ly|bytedance' or p_source = 'tiktok' or p_referrer ~* '(^|\.)tiktok\.com$' then 'tiktok'
    when p_agent ~* 'instagram' or p_source = 'instagram' or p_referrer ~* '(^|\.)instagram\.com$' then 'instagram'
    when p_agent ~* 'FBAN|FBAV|FB_IAB' or p_source = 'facebook' or p_referrer ~* '(^|\.)(facebook|messenger|fb)\.(com|me)$' then 'facebook'
    when p_source = 'youtube' or p_referrer ~* '(^|\.)(youtube\.com|youtu\.be)$' then 'youtube'
    when p_source = 'discord' or p_referrer ~* '(^|\.)discord(app)?\.com$' then 'discord'
    when p_referrer ~* '(^|\.)(google\.[a-z.]{2,6}|bing\.com|duckduckgo\.com|ecosia\.org)$' then 'search'
    when coalesce(p_referrer, '') <> '' then 'other'
    else 'direct' end
$$;
revoke all on function private.visit_source(text, text, text) from public, anon, authenticated;

create function private.visit_page(p_path text)
returns text
language sql immutable set search_path = ''
as $$
  select case
    when s = '' then 'home'
    when p like 'auth/register%' then 'register'
    when s in ('community', 'builds', 'components', 'techlab', 'knowledge', 'spots', 'u', 'ranks', 'quiz', 'checklist', 'cheatsheet', 'install') then s
    else 'other' end
  from (select p, split_part(p, '/', 1) as s
          from (select regexp_replace(coalesce(p_path, ''), '^/(pl|en)(/|$)|^/', '') as p) a) b
$$;
revoke all on function private.visit_page(text) from public, anon, authenticated;

create function public.track_visit(p_path text, p_referrer text default null, p_source text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_agent text := left(coalesce(h ->> 'user-agent', ''), 400);
  v_ip text := coalesce(h ->> 'cf-connecting-ip', split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1));
  v_day date := (now() at time zone 'Europe/Warsaw')::date;
  v_salt text;
  v_views integer;
begin
  -- Roboty, testy automatyczne i zespół nie są odwiedzającymi.
  if v_agent = '' or v_ip = '' or v_agent ~* 'bot|crawl|spider|headless|lighthouse|preview|facebookexternalhit|curl|python|fpvtest' or private.is_staff() then
    return;
  end if;
  -- IPv6: telefony często zmieniają końcówkę adresu, więc bierzemy tylko część sieci (/64).
  if position(':' in v_ip) > 0 then
    v_ip := array_to_string((string_to_array(v_ip, ':'))[1:4], ':');
  end if;
  insert into private.visit_salts (day) values (v_day) on conflict do nothing;
  if found then
    delete from private.visit_salts where day < v_day;
    delete from private.visit_seen where day < v_day;
  end if;
  select salt into v_salt from private.visit_salts where day = v_day;
  -- Hamulec: najwyżej 5000 osób dziennie i 200 odsłon na osobę (ochrona darmowej bazy przed zalewem).
  if (select visitors from private.visit_days where day = v_day) >= 5000 then
    return;
  end if;
  insert into private.visit_seen as s (day, visitor) values (v_day, sha256(convert_to(v_salt || '|' || v_ip || '|' || v_agent, 'UTF8')))
    on conflict (day, visitor) do update set views = s.views + 1 where s.views < 200
    returning views into v_views;
  if v_views is null then
    return;
  end if;
  insert into private.visit_days as d (day, visitors, views) values (v_day, (v_views = 1)::int, 1)
    on conflict (day) do update set visitors = d.visitors + excluded.visitors, views = d.views + 1;
  insert into private.visit_items as i (day, kind, key, total) values (v_day, 'page', private.visit_page(left(p_path, 200)), 1)
    on conflict (day, kind, key) do update set total = i.total + 1;
  if v_views = 1 then
    insert into private.visit_items as i (day, kind, key, total)
      values (v_day, 'source', private.visit_source(left(p_referrer, 200), left(p_source, 20), v_agent), 1)
      on conflict (day, kind, key) do update set total = i.total + 1;
  end if;
end $$;
revoke all on function public.track_visit(text, text, text) from public;
grant execute on function public.track_visit(text, text, text) to anon, authenticated;

create function public.admin_visit_stats()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Warsaw')::date;
begin
  perform private.require_staff_mfa(true);
  return jsonb_build_object(
    'since', (select min(day) from private.visit_days),
    'days', (
      select jsonb_agg(jsonb_build_object('day', g::date, 'visitors', coalesce(d.visitors, 0), 'views', coalesce(d.views, 0), 'signups', coalesce(s.n, 0)) order by g)
        from generate_series(v_today - 29, v_today, interval '1 day') g
        left join private.visit_days d on d.day = g::date
        left join (select (p.created_at at time zone 'Europe/Warsaw')::date as day, count(*)::int as n
                     from public.profiles p join auth.users u on u.id = p.id
                    where u.email not like 'fpvtest-%@example.com' group by 1) s on s.day = g::date),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'total', n) order by n desc, key)
        from (select key, sum(total)::int n from private.visit_items where kind = 'source' and day > v_today - 30 group by key) x), '[]'),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'total', n) order by n desc, key)
        from (select key, sum(total)::int n from private.visit_items where kind = 'page' and day > v_today - 30 group by key) x), '[]'));
end $$;
revoke all on function public.admin_visit_stats() from public, anon;
grant execute on function public.admin_visit_stats() to authenticated;
