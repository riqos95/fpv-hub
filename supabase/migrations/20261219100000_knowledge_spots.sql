-- =============================================================================
-- Etap 6: Baza wiedzy (artykuły markdown) i Miejscówki (mapa, prywatność lokalizacji).
--
-- Zasady:
--   * artykuły piszą wyłącznie osoby z rolą (owner/moderator) w sesji aal2 (MFA);
--     moderator edytuje tylko własne artykuły, owner wszystkie; każda zmiana w audit logu,
--   * kategorie artykułów zmienia tylko owner z MFA (bez zmian w kodzie),
--   * dokładna lokalizacja miejscówki jest w osobnej tabeli widocznej tylko dla autora;
--     publicznie widać pozycję dokładną albo zaokrągloną do siatki ~2 km (wybór autora),
--   * komentarze, zapisane i zgłoszenia obejmują artykuły i miejscówki.
-- =============================================================================

create function private.is_staff_mfa()
returns boolean
language sql stable security definer set search_path = ''
as $$ select private.is_staff() and private.is_aal2() and not private.is_banned() $$;
revoke all on function private.is_staff_mfa() from public;
grant execute on function private.is_staff_mfa() to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- article_categories
-- -----------------------------------------------------------------------------
create table public.article_categories (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name_pl    text not null check (char_length(btrim(name_pl)) between 1 and 60),
  name_en    text not null check (char_length(btrim(name_en)) between 1 and 60),
  position   smallint not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.article_categories enable row level security;
revoke all on public.article_categories from anon, authenticated;
grant select on public.article_categories to anon, authenticated;
grant insert (id, slug, name_pl, name_en, position, is_active) on public.article_categories to authenticated;
grant update (slug, name_pl, name_en, position, is_active) on public.article_categories to authenticated;
grant delete on public.article_categories to authenticated;

create policy "article_categories: public reads active"
  on public.article_categories for select to anon, authenticated
  using (is_active or (select private.is_staff()));
create policy "article_categories: owner mfa inserts"
  on public.article_categories for insert to authenticated with check ((select private.is_owner_mfa()));
create policy "article_categories: owner mfa updates"
  on public.article_categories for update to authenticated
  using ((select private.is_owner_mfa())) with check ((select private.is_owner_mfa()));
create policy "article_categories: owner mfa deletes"
  on public.article_categories for delete to authenticated using ((select private.is_owner_mfa()));

create trigger article_categories_touch before update on public.article_categories
  for each row execute function private.touch_updated_at();
create trigger article_categories_audit after insert or update or delete on public.article_categories
  for each row execute function private.audit_row_change();

insert into public.article_categories (slug, name_pl, name_en, position) values
  ('basics', 'Podstawy FPV', 'FPV basics', 10),
  ('betaflight', 'Betaflight', 'Betaflight', 20),
  ('expresslrs', 'ExpressLRS', 'ExpressLRS', 30),
  ('analog', 'Wideo analogowe', 'Analog video', 40),
  ('dji', 'DJI', 'DJI', 50),
  ('walksnail', 'Walksnail', 'Walksnail', 60),
  ('hdzero', 'HDZero', 'HDZero', 70),
  ('lipo', 'Baterie LiPo', 'LiPo batteries', 80),
  ('long-range', 'Long range', 'Long range', 90),
  ('freestyle', 'Freestyle', 'Freestyle', 100),
  ('building', 'Budowa drona', 'Building', 110),
  ('troubleshooting', 'Diagnostyka', 'Troubleshooting', 120),
  ('safety', 'Bezpieczeństwo', 'Safety', 130),
  ('regulations', 'Przepisy', 'Regulations', 140)
on conflict (slug) do nothing;

-- -----------------------------------------------------------------------------
-- articles
-- -----------------------------------------------------------------------------
create table public.articles (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 100),
  category_id   uuid not null references public.article_categories (id) on delete restrict,
  title         text not null check (char_length(btrim(title)) between 3 and 160),
  excerpt       text check (char_length(excerpt) <= 300),
  body          text not null check (char_length(body) between 1 and 50000),
  level         text not null default 'beginner' check (level in ('beginner', 'intermediate', 'advanced')),
  author_id     uuid default auth.uid() references public.profiles (id) on delete set null,
  is_demo       boolean not null default false,
  published_at  timestamptz,
  comment_count integer not null default 0,
  edited_at     timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint articles_author_or_demo check (author_id is not null or is_demo)
);
create index articles_list_idx on public.articles (published_at desc, id desc) where published_at is not null;
create index articles_category_idx on public.articles (category_id, published_at desc) where published_at is not null;

alter table public.articles enable row level security;
revoke all on public.articles from anon, authenticated;
grant select on public.articles to anon, authenticated;
grant insert (id, slug, category_id, title, excerpt, body, level, author_id, published_at) on public.articles to authenticated;
grant update (slug, category_id, title, excerpt, body, level, published_at) on public.articles to authenticated;
grant delete on public.articles to authenticated;

create policy "articles: public reads published"
  on public.articles for select to anon, authenticated
  using (published_at is not null or (select private.is_staff()));
create policy "articles: staff mfa writes own"
  on public.articles for insert to authenticated
  with check (author_id = (select auth.uid()) and (select private.is_staff_mfa()));
create policy "articles: staff mfa updates"
  on public.articles for update to authenticated
  using ((select private.is_staff_mfa()) and ((select private.is_owner()) or author_id = (select auth.uid())))
  with check ((select private.is_staff_mfa()));
create policy "articles: staff mfa deletes"
  on public.articles for delete to authenticated
  using ((select private.is_staff_mfa()) and ((select private.is_owner()) or author_id = (select auth.uid())));

create function private.articles_before_write()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.edited_at := null;
    new.comment_count := 0;
    if new.published_at is not null then new.published_at := now(); end if;
    return new;
  end if;
  if new.published_at is not null and old.published_at is null then
    new.published_at := now();
  elsif new.published_at is not null then
    new.published_at := old.published_at;
  end if;
  if (new.slug, new.category_id, new.title, new.excerpt, new.body, new.level)
       is distinct from (old.slug, old.category_id, old.title, old.excerpt, old.body, old.level) then
    new.updated_at := now();
    if old.published_at is not null then new.edited_at := now(); end if;
  end if;
  return new;
end $$;

create trigger articles_before_write before insert or update on public.articles
  for each row execute function private.articles_before_write();
create trigger articles_audit after insert or update or delete on public.articles
  for each row execute function private.audit_row_change();

-- -----------------------------------------------------------------------------
-- spots (miejscówki). Pozycja publiczna liczona przez bazę z prywatnej lokalizacji.
-- -----------------------------------------------------------------------------
create table public.spots (
  id            uuid primary key default gen_random_uuid(),
  author_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 3 and 100),
  description   text check (char_length(description) <= 3000),
  terrain       text not null check (terrain in ('field', 'forest', 'urban', 'industrial', 'park', 'beach', 'mountain', 'water', 'other')),
  obstacles     text check (char_length(obstacles) <= 500),
  access        text not null default 'unknown' check (access in ('public', 'permission', 'restricted', 'unknown')),
  hide_exact    boolean not null default true,
  public_lat    numeric(8, 5) check (public_lat between -90 and 90),
  public_lng    numeric(8, 5) check (public_lng between -180 and 180),
  rating_avg    numeric(3, 2),
  rating_count  integer not null default 0,
  comment_count integer not null default 0,
  hidden_at     timestamptz,
  hidden_by     uuid references auth.users (id) on delete set null,
  hidden_reason text check (char_length(hidden_reason) <= 500),
  edited_at     timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index spots_list_idx on public.spots (created_at desc) where hidden_at is null and public_lat is not null;
create index spots_author_idx on public.spots (author_id, created_at desc);

alter table public.spots enable row level security;
revoke all on public.spots from anon, authenticated;
grant select on public.spots to anon, authenticated;
grant insert (id, author_id, name, description, terrain, obstacles, access, hide_exact) on public.spots to authenticated;
grant update (name, description, terrain, obstacles, access, hide_exact) on public.spots to authenticated;
grant delete on public.spots to authenticated;

create policy "spots: read visible"
  on public.spots for select to anon, authenticated
  using (hidden_at is null or author_id = (select auth.uid()) or (select private.is_staff()));
create policy "spots: author inserts"
  on public.spots for insert to authenticated
  with check (author_id = (select auth.uid()) and (select private.can_write()));
create policy "spots: author updates"
  on public.spots for update to authenticated
  using (author_id = (select auth.uid()) and (select private.can_write()))
  with check (author_id = (select auth.uid()));
create policy "spots: author deletes"
  on public.spots for delete to authenticated
  using (author_id = (select auth.uid()));

-- Siatka zaokrąglenia: 0,02° szerokości (~2,2 km) i 0,03° długości (~2 km w Polsce).
create function private.public_position(p_lat numeric, p_lng numeric, p_hide boolean)
returns numeric[]
language sql immutable set search_path = ''
as $$
  select case when p_hide
    then array[round(round(p_lat / 0.02) * 0.02, 5), round(round(p_lng / 0.03) * 0.03, 5)]
    else array[round(p_lat, 5), round(p_lng, 5)]
  end
$$;

create function private.spots_before_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_loc record;
  v_pos numeric[];
begin
  if tg_op = 'INSERT' then
    perform private.enforce_rate_limit(
      (select count(*) from public.spots s where s.author_id = new.author_id and s.created_at > now() - interval '1 day'),
      10
    );
    new.created_at := now(); new.updated_at := now(); new.edited_at := null;
    new.public_lat := null; new.public_lng := null;
    new.rating_avg := null; new.rating_count := 0; new.comment_count := 0;
    new.hidden_at := null; new.hidden_by := null; new.hidden_reason := null;
    return new;
  end if;
  if (new.name, new.description, new.terrain, new.obstacles, new.access, new.hide_exact)
       is distinct from (old.name, old.description, old.terrain, old.obstacles, old.access, old.hide_exact) then
    new.updated_at := now();
    new.edited_at := now();
  end if;
  if new.hide_exact is distinct from old.hide_exact then
    select lat, lng into v_loc from public.spot_locations where spot_id = new.id;
    if found then
      v_pos := private.public_position(v_loc.lat, v_loc.lng, new.hide_exact);
      new.public_lat := v_pos[1]; new.public_lng := v_pos[2];
    end if;
  end if;
  return new;
end $$;

create trigger spots_before_write before insert or update on public.spots
  for each row execute function private.spots_before_write();

-- Dokładna lokalizacja: tylko autor (także staff jej nie widzi).
create table public.spot_locations (
  spot_id    uuid primary key references public.spots (id) on delete cascade,
  lat        numeric(9, 6) not null check (lat between -90 and 90),
  lng        numeric(9, 6) not null check (lng between -180 and 180),
  updated_at timestamptz not null default now()
);

alter table public.spot_locations enable row level security;
revoke all on public.spot_locations from anon, authenticated;
grant select on public.spot_locations to authenticated;
grant insert (spot_id, lat, lng) on public.spot_locations to authenticated;
grant update (lat, lng) on public.spot_locations to authenticated;

create policy "spot_locations: author only"
  on public.spot_locations for select to authenticated
  using (exists (select 1 from public.spots s where s.id = spot_id and s.author_id = (select auth.uid())));
create policy "spot_locations: author sets"
  on public.spot_locations for insert to authenticated
  with check (
    (select private.can_write())
    and exists (select 1 from public.spots s where s.id = spot_id and s.author_id = (select auth.uid()))
  );
create policy "spot_locations: author updates"
  on public.spot_locations for update to authenticated
  using (exists (select 1 from public.spots s where s.id = spot_id and s.author_id = (select auth.uid())) and (select private.can_write()))
  with check (exists (select 1 from public.spots s where s.id = spot_id and s.author_id = (select auth.uid())));

create function private.spot_locations_after_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_pos numeric[];
begin
  select private.public_position(new.lat, new.lng, s.hide_exact) into v_pos from public.spots s where s.id = new.spot_id;
  update public.spots
    set public_lat = v_pos[1], public_lng = v_pos[2],
        edited_at = case when tg_op = 'UPDATE' then now() else edited_at end
    where id = new.spot_id;
  return new;
end $$;

create trigger spot_locations_after_write after insert or update on public.spot_locations
  for each row execute function private.spot_locations_after_write();

-- -----------------------------------------------------------------------------
-- spot_media: do 4 zdjęć (bucket `spot-media`). Kompresja w przeglądarce usuwa EXIF (w tym GPS).
-- -----------------------------------------------------------------------------
create table public.spot_media (
  id         uuid primary key default gen_random_uuid(),
  spot_id    uuid not null references public.spots (id) on delete cascade,
  path       text not null unique,
  position   smallint not null default 0 check (position between 0 and 3),
  width      integer check (width between 1 and 10000),
  height     integer check (height between 1 and 10000),
  created_at timestamptz not null default now()
);
create index spot_media_spot_idx on public.spot_media (spot_id, position);

alter table public.spot_media enable row level security;
revoke all on public.spot_media from anon, authenticated;
grant select on public.spot_media to anon, authenticated;
grant insert (spot_id, path, position, width, height) on public.spot_media to authenticated;
grant delete on public.spot_media to authenticated;

create policy "spot_media: read with spot"
  on public.spot_media for select to anon, authenticated
  using (exists (select 1 from public.spots s where s.id = spot_id));
create policy "spot_media: author adds"
  on public.spot_media for insert to authenticated
  with check (
    (select private.can_write())
    and exists (select 1 from public.spots s where s.id = spot_id and s.author_id = (select auth.uid()))
  );
create policy "spot_media: author deletes"
  on public.spot_media for delete to authenticated
  using (exists (select 1 from public.spots s where s.id = spot_id and s.author_id = (select auth.uid())));

create function private.spot_media_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_author uuid;
begin
  select author_id into v_author from public.spots where id = new.spot_id;
  if v_author is null or (auth.uid() is not null and v_author <> auth.uid()) then
    raise exception 'media can be added only to own spot' using errcode = '42501';
  end if;
  if new.path !~ ('^' || v_author::text || '/' || new.spot_id::text || '/[A-Za-z0-9._-]{1,80}\.(webp|jpg)$') then
    raise exception 'image path must be <author>/<spot>/<file>.webp|jpg' using errcode = '22023';
  end if;
  if (select count(*) from public.spot_media m where m.spot_id = new.spot_id) >= 4 then
    raise exception 'too many images' using errcode = '22023';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'spot-media' and o.name = new.path
      and coalesce(o.owner_id::text, o.owner::text) = v_author::text
  ) then
    raise exception 'media file not found' using errcode = '22023';
  end if;
  new.created_at := now();
  return new;
end $$;

create trigger spot_media_before_insert before insert on public.spot_media
  for each row execute function private.spot_media_before_insert();

-- -----------------------------------------------------------------------------
-- spot_ratings: ocena 1–5, prywatna (publiczna jest średnia); nie własnej miejscówki.
-- -----------------------------------------------------------------------------
create table public.spot_ratings (
  spot_id    uuid not null references public.spots (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  rating     smallint not null check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (spot_id, user_id)
);
create index spot_ratings_user_idx on public.spot_ratings (user_id);

alter table public.spot_ratings enable row level security;
revoke all on public.spot_ratings from anon, authenticated;
grant select on public.spot_ratings to authenticated;
grant insert (spot_id, user_id, rating) on public.spot_ratings to authenticated;
grant update (rating) on public.spot_ratings to authenticated;
grant delete on public.spot_ratings to authenticated;

create policy "spot_ratings: user reads own"
  on public.spot_ratings for select to authenticated
  using (user_id = (select auth.uid()));
create policy "spot_ratings: user rates others' spots"
  on public.spot_ratings for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.can_write())
    and exists (select 1 from public.spots s where s.id = spot_id and s.hidden_at is null and s.author_id <> (select auth.uid()))
  );
create policy "spot_ratings: user updates own"
  on public.spot_ratings for update to authenticated
  using (user_id = (select auth.uid()) and (select private.can_write()))
  with check (user_id = (select auth.uid()));
create policy "spot_ratings: user deletes own"
  on public.spot_ratings for delete to authenticated
  using (user_id = (select auth.uid()));

create function private.spot_ratings_before_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.enforce_rate_limit(
      (select count(*) from public.spot_ratings r where r.user_id = new.user_id and r.updated_at > now() - interval '1 hour'),
      300
    );
    new.created_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger spot_ratings_before_write before insert or update on public.spot_ratings
  for each row execute function private.spot_ratings_before_write();

create function private.spot_ratings_after_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_spot uuid := coalesce(new.spot_id, old.spot_id);
begin
  update public.spots s
    set rating_avg = r.avg, rating_count = r.cnt
    from (select round(avg(rating)::numeric, 2) as avg, count(*)::int as cnt from public.spot_ratings where spot_id = v_spot) r
    where s.id = v_spot;
  return coalesce(new, old);
end $$;

create trigger spot_ratings_after_change after insert or update or delete on public.spot_ratings
  for each row execute function private.spot_ratings_after_change();

-- -----------------------------------------------------------------------------
-- comments: także artykuły i miejscówki.
-- -----------------------------------------------------------------------------
alter table public.comments add column article_id uuid references public.articles (id) on delete cascade;
alter table public.comments add column spot_id uuid references public.spots (id) on delete cascade;
alter table public.comments drop constraint comments_one_target;
alter table public.comments add constraint comments_one_target check (num_nonnulls(post_id, build_id, article_id, spot_id) = 1);
create index comments_article_idx on public.comments (article_id, created_at) where article_id is not null;
create index comments_spot_idx on public.comments (spot_id, created_at) where spot_id is not null;
grant insert (article_id, spot_id) on public.comments to authenticated;

drop policy "comments: read on visible content" on public.comments;
create policy "comments: read on visible content"
  on public.comments for select to anon, authenticated
  using (
    (
      (post_id is not null and exists (select 1 from public.posts p where p.id = post_id))
      or (build_id is not null and exists (select 1 from public.builds b where b.id = build_id))
      or (article_id is not null and exists (select 1 from public.articles a where a.id = article_id))
      or (spot_id is not null and exists (select 1 from public.spots s where s.id = spot_id))
    )
    and (hidden_at is null or author_id = (select auth.uid()) or (select private.is_staff()))
  );

drop policy "comments: author inserts on published content" on public.comments;
create policy "comments: author inserts on published content"
  on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (select private.can_write())
    and (
      (post_id is not null and exists (select 1 from public.posts p where p.id = post_id and p.published_at is not null and p.hidden_at is null))
      or (build_id is not null and exists (select 1 from public.builds b where b.id = build_id and b.published_at is not null and b.hidden_at is null))
      or (article_id is not null and exists (select 1 from public.articles a where a.id = article_id and a.published_at is not null))
      or (spot_id is not null and exists (select 1 from public.spots s where s.id = spot_id and s.hidden_at is null))
    )
  );

create or replace function private.comments_before_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_parent public.comments;
begin
  if tg_op = 'INSERT' then
    perform private.enforce_rate_limit(
      (select count(*) from public.comments c where c.author_id = new.author_id and c.created_at > now() - interval '1 hour'),
      60
    );
    if new.parent_id is not null then
      select * into v_parent from public.comments where id = new.parent_id;
      if v_parent.id is null
         or v_parent.post_id is distinct from new.post_id
         or v_parent.build_id is distinct from new.build_id
         or v_parent.article_id is distinct from new.article_id
         or v_parent.spot_id is distinct from new.spot_id then
        raise exception 'reply must belong to the same post' using errcode = '22023';
      end if;
      if v_parent.parent_id is not null then
        new.parent_id := v_parent.parent_id;
      end if;
    end if;
    new.created_at := now();
    new.edited_at := null;
    new.hidden_at := null; new.hidden_by := null; new.hidden_reason := null;
  elsif new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end $$;

-- notifications: także artykuły i miejscówki.
alter table public.notifications add column article_id uuid references public.articles (id) on delete cascade;
alter table public.notifications add column spot_id uuid references public.spots (id) on delete cascade;

drop function private.notify(uuid, uuid, text, uuid, uuid, uuid);
create function private.notify(
  p_recipient uuid, p_actor uuid, p_type text, p_post uuid, p_comment uuid,
  p_build uuid default null, p_article uuid default null, p_spot uuid default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_recipient is null or p_recipient = p_actor then
    return;
  end if;
  insert into public.notifications (recipient_id, actor_id, type, post_id, comment_id, build_id, article_id, spot_id)
  values (p_recipient, p_actor, p_type, p_post, p_comment, p_build, p_article, p_spot);
end $$;
revoke all on function private.notify(uuid, uuid, text, uuid, uuid, uuid, uuid, uuid) from public, anon, authenticated;

create or replace function private.comments_after_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_target_author uuid;
  v_parent_author uuid;
  v_row public.comments := coalesce(new, old);
  v_delta int := case when tg_op = 'INSERT' then 1 else -1 end;
begin
  if v_row.post_id is not null then
    update public.posts set comment_count = greatest(comment_count + v_delta, 0) where id = v_row.post_id
      returning author_id into v_target_author;
  elsif v_row.build_id is not null then
    update public.builds set comment_count = greatest(comment_count + v_delta, 0) where id = v_row.build_id
      returning author_id into v_target_author;
  elsif v_row.article_id is not null then
    update public.articles set comment_count = greatest(comment_count + v_delta, 0) where id = v_row.article_id
      returning author_id into v_target_author;
  else
    update public.spots set comment_count = greatest(comment_count + v_delta, 0) where id = v_row.spot_id
      returning author_id into v_target_author;
  end if;
  if tg_op = 'INSERT' then
    if new.parent_id is not null then
      select author_id into v_parent_author from public.comments where id = new.parent_id;
      perform private.notify(v_parent_author, new.author_id, 'reply', new.post_id, new.id, new.build_id, new.article_id, new.spot_id);
    end if;
    if v_target_author is distinct from v_parent_author then
      perform private.notify(v_target_author, new.author_id, 'comment', new.post_id, new.id, new.build_id, new.article_id, new.spot_id);
    end if;
  end if;
  return v_row;
end $$;

create or replace function private.reactions_after_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_recipient uuid;
  v_comment public.comments;
begin
  if tg_op = 'INSERT' then
    if new.post_id is not null then
      update public.posts set reaction_count = reaction_count + 1 where id = new.post_id
        returning author_id into v_recipient;
      perform private.notify(v_recipient, new.user_id, 'reaction', new.post_id, null);
    else
      select * into v_comment from public.comments where id = new.comment_id;
      perform private.notify(v_comment.author_id, new.user_id, 'reaction', v_comment.post_id, new.comment_id,
                             v_comment.build_id, v_comment.article_id, v_comment.spot_id);
    end if;
    return new;
  end if;
  if old.post_id is not null then
    update public.posts set reaction_count = greatest(reaction_count - 1, 0) where id = old.post_id;
  end if;
  return old;
end $$;

-- -----------------------------------------------------------------------------
-- bookmarks i reports: artykuły i miejscówki.
-- -----------------------------------------------------------------------------
alter table public.bookmarks add column article_id uuid references public.articles (id) on delete cascade;
alter table public.bookmarks add column spot_id uuid references public.spots (id) on delete cascade;
alter table public.bookmarks drop constraint bookmarks_one_target;
alter table public.bookmarks add constraint bookmarks_one_target
  check (num_nonnulls(post_id, build_id, component_id, article_id, spot_id) = 1);
create unique index bookmarks_user_article_uq on public.bookmarks (user_id, article_id) where article_id is not null;
create unique index bookmarks_user_spot_uq on public.bookmarks (user_id, spot_id) where spot_id is not null;
grant insert (article_id, spot_id) on public.bookmarks to authenticated;

drop policy "bookmarks: insert own" on public.bookmarks;
create policy "bookmarks: insert own"
  on public.bookmarks for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      (post_id is not null and exists (select 1 from public.posts p where p.id = post_id))
      or (build_id is not null and exists (select 1 from public.builds b where b.id = build_id))
      or (component_id is not null and exists (select 1 from public.components c where c.id = component_id))
      or (article_id is not null and exists (select 1 from public.articles a where a.id = article_id))
      or (spot_id is not null and exists (select 1 from public.spots s where s.id = spot_id))
    )
  );

alter table public.reports add column spot_id uuid references public.spots (id) on delete set null;
alter table public.reports drop constraint reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('post', 'comment', 'profile', 'build', 'review', 'spot'));
create unique index reports_open_spot_uq on public.reports (reporter_id, spot_id) where status = 'open' and spot_id is not null;
grant insert (spot_id) on public.reports to authenticated;

drop policy "reports: user reports" on public.reports;
create policy "reports: user reports"
  on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (select private.can_write())
    and num_nonnulls(post_id, comment_id, profile_id, build_id, review_id, spot_id) = 1
    and case target_type
      when 'post' then post_id is not null and exists (select 1 from public.posts p where p.id = post_id)
      when 'comment' then comment_id is not null and exists (select 1 from public.comments c where c.id = comment_id)
      when 'profile' then profile_id is not null and profile_id <> (select auth.uid())
      when 'build' then build_id is not null
        and exists (select 1 from public.builds b where b.id = build_id and b.author_id is distinct from (select auth.uid()))
      when 'review' then review_id is not null
        and exists (select 1 from public.component_reviews r where r.id = review_id and r.author_id <> (select auth.uid()))
      when 'spot' then spot_id is not null
        and exists (select 1 from public.spots s where s.id = spot_id and s.author_id <> (select auth.uid()))
    end
  );

-- -----------------------------------------------------------------------------
-- Moderacja miejscówek i komentarzy (RPC: staff + MFA, audyt, ochrona treści ownera).
-- -----------------------------------------------------------------------------
create function public.mod_set_spot_hidden(p_spot uuid, p_hidden boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.spots;
begin
  perform private.require_staff_mfa(false);
  select * into v_old from public.spots where id = p_spot;
  if v_old.id is null then
    raise exception 'spot not found' using errcode = '22023';
  end if;
  if not private.is_owner() and private.is_owner(v_old.author_id) then
    raise exception 'moderators cannot moderate owner content' using errcode = '42501';
  end if;
  update public.spots
    set hidden_at = case when p_hidden then now() end,
        hidden_by = case when p_hidden then auth.uid() end,
        hidden_reason = case when p_hidden then p_reason end
    where id = p_spot;
  perform private.write_audit(
    case when p_hidden then 'spot.hide' else 'spot.unhide' end, 'spots', p_spot::text,
    jsonb_build_object('hidden_at', v_old.hidden_at, 'hidden_reason', v_old.hidden_reason),
    jsonb_build_object('hidden', p_hidden, 'reason', p_reason)
  );
  if p_hidden then
    perform private.notify(v_old.author_id, null, 'moderation', null, null, null, null, p_spot);
  end if;
end $$;
revoke all on function public.mod_set_spot_hidden(uuid, boolean, text) from public, anon;
grant execute on function public.mod_set_spot_hidden(uuid, boolean, text) to authenticated;

create or replace function public.mod_set_comment_hidden(p_comment uuid, p_hidden boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.comments;
begin
  perform private.require_staff_mfa(false);
  select * into v_old from public.comments where id = p_comment;
  if v_old.id is null then
    raise exception 'comment not found' using errcode = '22023';
  end if;
  if not private.is_owner() and private.is_owner(v_old.author_id) then
    raise exception 'moderators cannot moderate owner content' using errcode = '42501';
  end if;
  update public.comments
    set hidden_at = case when p_hidden then now() end,
        hidden_by = case when p_hidden then auth.uid() end,
        hidden_reason = case when p_hidden then p_reason end
    where id = p_comment;
  perform private.write_audit(
    case when p_hidden then 'comment.hide' else 'comment.unhide' end, 'comments', p_comment::text,
    jsonb_build_object('hidden_at', v_old.hidden_at, 'hidden_reason', v_old.hidden_reason),
    jsonb_build_object('hidden', p_hidden, 'reason', p_reason)
  );
  if p_hidden then
    perform private.notify(v_old.author_id, null, 'moderation', v_old.post_id, p_comment, v_old.build_id, v_old.article_id, v_old.spot_id);
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- Storage: zdjęcia miejscówek (jak buildy) i obrazy artykułów (staff + MFA).
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('spot-media', 'spot-media', true, 2097152, array['image/webp', 'image/jpeg']),
  ('article-media', 'article-media', true, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create function private.spot_media_upload_allowed(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_name);
begin
  if auth.uid() is null or private.is_banned() or array_length(v_parts, 1) <> 2 then
    return false;
  end if;
  if v_parts[1] <> auth.uid()::text or v_parts[2] !~ '^[0-9a-f-]{36}$' then
    return false;
  end if;
  if not exists (select 1 from public.spots s where s.id = v_parts[2]::uuid and s.author_id = auth.uid()) then
    return false;
  end if;
  if (select count(*) from storage.objects o where o.bucket_id = 'spot-media' and o.name like v_parts[1] || '/' || v_parts[2] || '/%') >= 8 then
    return false;
  end if;
  if (select count(*) from storage.objects o
        where o.bucket_id = 'spot-media' and o.name like v_parts[1] || '/%' and o.created_at > now() - interval '1 day') >= 30 then
    return false;
  end if;
  return true;
end $$;
revoke all on function private.spot_media_upload_allowed(text) from public;
grant execute on function private.spot_media_upload_allowed(text) to authenticated;

create policy "spot-media: upload to own spot"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'spot-media' and private.spot_media_upload_allowed(name));
create policy "spot-media: read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'spot-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "spot-media: delete own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'spot-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

create function private.article_media_upload_allowed(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_name);
begin
  if not private.is_staff_mfa() or array_length(v_parts, 1) <> 1 or v_parts[1] <> auth.uid()::text then
    return false;
  end if;
  if (select count(*) from storage.objects o
        where o.bucket_id = 'article-media' and o.name like v_parts[1] || '/%' and o.created_at > now() - interval '1 day') >= 50 then
    return false;
  end if;
  return true;
end $$;
revoke all on function private.article_media_upload_allowed(text) from public;
grant execute on function private.article_media_upload_allowed(text) to authenticated;

create policy "article-media: staff mfa uploads"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'article-media' and private.article_media_upload_allowed(name));
create policy "article-media: read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'article-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "article-media: staff deletes own"
  on storage.objects for delete to authenticated
  using (bucket_id = 'article-media' and (storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_staff_mfa()));
