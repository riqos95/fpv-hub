-- =============================================================================
-- FPV HUB, Etap 4: buildy i baza komponentów
--   component_categories (pola specyfikacji jako dane: nowe kategorie bez zmian w kodzie),
--   components (+ is_demo, verified), component_reviews (opinie), affiliate_links (fundament),
--   builds (+ build_components, build_media, build_ratings), kopiowanie buildu (RPC),
--   komentarze pod buildami (wspólna tabela comments), zapisywanie buildów i komponentów,
--   zgłoszenia buildów i opinii, powiadomienia, moderacja, bucket `build-media`.
-- Zasady jak w Etapie 3: RLS wszędzie, zapis tylko własnych treści, liczniki tylko przez
-- triggery, limity częstotliwości w bazie (P0429). Katalog komponentów i kategorii
-- edytuje wyłącznie owner z MFA (aal2); każda zmiana trafia do audit logu.
-- =============================================================================

-- Owner z potwierdzonym MFA i niezablokowany (zarządzanie katalogiem).
create function private.is_owner_mfa()
returns boolean
language sql stable security definer set search_path = ''
as $$ select private.is_owner() and private.is_aal2() and not private.is_banned() $$;
revoke all on function private.is_owner_mfa() from public;
grant execute on function private.is_owner_mfa() to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- component_categories
-- spec_fields: [{"key":"kv","type":"number|text|boolean","unit":"KV","label":{"pl":"…","en":"…"}}]
-- -----------------------------------------------------------------------------
create table public.component_categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name_pl     text not null check (char_length(btrim(name_pl)) between 1 and 60),
  name_en     text not null check (char_length(btrim(name_en)) between 1 and 60),
  icon        text check (icon ~ '^[a-z0-9-]{1,40}$'),
  spec_fields jsonb not null default '[]'::jsonb check (jsonb_typeof(spec_fields) = 'array'),
  position    integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.component_categories enable row level security;
revoke all on public.component_categories from anon, authenticated;
grant select on public.component_categories to anon, authenticated;
grant insert (slug, name_pl, name_en, icon, spec_fields, position, is_active) on public.component_categories to authenticated;
grant update (slug, name_pl, name_en, icon, spec_fields, position, is_active) on public.component_categories to authenticated;
grant delete on public.component_categories to authenticated;

create policy "component_categories: public read active"
  on public.component_categories for select to anon, authenticated
  using (is_active or (select private.is_staff()));
create policy "component_categories: owner with MFA inserts"
  on public.component_categories for insert to authenticated
  with check ((select private.is_owner_mfa()));
create policy "component_categories: owner with MFA updates"
  on public.component_categories for update to authenticated
  using ((select private.is_owner_mfa())) with check ((select private.is_owner_mfa()));
create policy "component_categories: owner with MFA deletes"
  on public.component_categories for delete to authenticated
  using ((select private.is_owner_mfa()));

create trigger component_categories_touch_updated_at
  before update on public.component_categories
  for each row execute function private.touch_updated_at();
create trigger component_categories_audit
  after insert or update or delete on public.component_categories
  for each row execute function private.audit_row_change();

-- -----------------------------------------------------------------------------
-- components (katalog). Dane przykładowe: is_demo = true; zweryfikowane: verified = true.
-- -----------------------------------------------------------------------------
create table public.components (
  id            uuid primary key default gen_random_uuid(),
  category_id   uuid not null references public.component_categories (id) on delete restrict,
  name          text not null check (char_length(btrim(name)) between 1 and 120),
  manufacturer  text not null check (char_length(btrim(manufacturer)) between 1 and 80),
  image_path    text check (char_length(image_path) <= 300),
  specs         jsonb not null default '{}'::jsonb check (jsonb_typeof(specs) = 'object'),
  price_pln     numeric(10, 2) check (price_pln >= 0 and price_pln < 1000000),
  description   text check (char_length(description) <= 5000),
  compatibility text check (char_length(compatibility) <= 2000),
  is_demo       boolean not null default false,
  verified      boolean not null default false,
  rating_avg    numeric(3, 2),
  review_count  integer not null default 0,
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index components_category_idx on public.components (category_id, name);
create index components_created_idx on public.components (created_at desc);
create index components_manufacturer_idx on public.components (lower(manufacturer));

alter table public.components enable row level security;
revoke all on public.components from anon, authenticated;
grant select on public.components to anon, authenticated;
grant insert (id, category_id, name, manufacturer, image_path, specs, price_pln, description, compatibility, is_demo, verified)
  on public.components to authenticated;
grant update (category_id, name, manufacturer, image_path, specs, price_pln, description, compatibility, is_demo, verified)
  on public.components to authenticated;
grant delete on public.components to authenticated;

create policy "components: public read"
  on public.components for select to anon, authenticated using (true);
create policy "components: owner with MFA inserts"
  on public.components for insert to authenticated
  with check ((select private.is_owner_mfa()));
create policy "components: owner with MFA updates"
  on public.components for update to authenticated
  using ((select private.is_owner_mfa())) with check ((select private.is_owner_mfa()));
create policy "components: owner with MFA deletes"
  on public.components for delete to authenticated
  using ((select private.is_owner_mfa()));

create trigger components_touch_updated_at
  before update on public.components
  for each row execute function private.touch_updated_at();
create trigger components_audit
  after insert or update or delete on public.components
  for each row execute function private.audit_row_change();

-- -----------------------------------------------------------------------------
-- affiliate_links: fundament pod linki afiliacyjne (bez integracji i bez UI).
-- -----------------------------------------------------------------------------
create table public.affiliate_links (
  id           uuid primary key default gen_random_uuid(),
  component_id uuid not null references public.components (id) on delete cascade,
  store_name   text not null check (char_length(btrim(store_name)) between 1 and 80),
  url          text not null check (url ~ '^https://' and char_length(url) <= 1000),
  is_active    boolean not null default false,
  created_at   timestamptz not null default now()
);
create index affiliate_links_component_idx on public.affiliate_links (component_id);

alter table public.affiliate_links enable row level security;
revoke all on public.affiliate_links from anon, authenticated;
grant select on public.affiliate_links to anon, authenticated;
grant insert (component_id, store_name, url, is_active) on public.affiliate_links to authenticated;
grant update (store_name, url, is_active) on public.affiliate_links to authenticated;
grant delete on public.affiliate_links to authenticated;

create policy "affiliate_links: public read active"
  on public.affiliate_links for select to anon, authenticated
  using (is_active or (select private.is_staff()));
create policy "affiliate_links: owner with MFA inserts"
  on public.affiliate_links for insert to authenticated
  with check ((select private.is_owner_mfa()));
create policy "affiliate_links: owner with MFA updates"
  on public.affiliate_links for update to authenticated
  using ((select private.is_owner_mfa())) with check ((select private.is_owner_mfa()));
create policy "affiliate_links: owner with MFA deletes"
  on public.affiliate_links for delete to authenticated
  using ((select private.is_owner_mfa()));

create trigger affiliate_links_audit
  after insert or update or delete on public.affiliate_links
  for each row execute function private.audit_row_change();

-- -----------------------------------------------------------------------------
-- component_reviews: opinia (ocena 1–5 + tekst), jedna na użytkownika i komponent.
-- -----------------------------------------------------------------------------
create table public.component_reviews (
  id            uuid primary key default gen_random_uuid(),
  component_id  uuid not null references public.components (id) on delete cascade,
  author_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  rating        smallint not null check (rating between 1 and 5),
  body          text check (char_length(body) <= 2000),
  edited_at     timestamptz,
  hidden_at     timestamptz,
  hidden_by     uuid references auth.users (id) on delete set null,
  hidden_reason text check (char_length(hidden_reason) <= 500),
  created_at    timestamptz not null default now(),
  unique (component_id, author_id)
);
create index component_reviews_component_idx on public.component_reviews (component_id, created_at desc);
create index component_reviews_author_idx on public.component_reviews (author_id);

alter table public.component_reviews enable row level security;
revoke all on public.component_reviews from anon, authenticated;
grant select on public.component_reviews to anon, authenticated;
grant insert (id, component_id, author_id, rating, body) on public.component_reviews to authenticated;
grant update (rating, body) on public.component_reviews to authenticated;
grant delete on public.component_reviews to authenticated;

create policy "component_reviews: read visible"
  on public.component_reviews for select to anon, authenticated
  using (hidden_at is null or author_id = (select auth.uid()) or (select private.is_staff()));
create policy "component_reviews: author inserts"
  on public.component_reviews for insert to authenticated
  with check (author_id = (select auth.uid()) and (select private.can_write()));
create policy "component_reviews: author updates"
  on public.component_reviews for update to authenticated
  using (author_id = (select auth.uid()) and (select private.can_write()))
  with check (author_id = (select auth.uid()));
create policy "component_reviews: author deletes"
  on public.component_reviews for delete to authenticated
  using (author_id = (select auth.uid()));

create function private.component_reviews_before_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.enforce_rate_limit(
      (select count(*) from public.component_reviews r where r.author_id = new.author_id and r.created_at > now() - interval '1 day'),
      30
    );
    new.created_at := now();
    new.edited_at := null;
    new.hidden_at := null; new.hidden_by := null; new.hidden_reason := null;
  elsif new.body is distinct from old.body or new.rating is distinct from old.rating then
    new.edited_at := now();
  end if;
  return new;
end $$;

create trigger component_reviews_before_write
  before insert or update on public.component_reviews
  for each row execute function private.component_reviews_before_write();

-- Średnia i liczba opinii (tylko widoczne).
create function private.recalc_component_rating(p_component uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.components c
    set rating_avg = s.avg, review_count = s.cnt
    from (
      select round(avg(rating)::numeric, 2) as avg, count(*)::int as cnt
      from public.component_reviews where component_id = p_component and hidden_at is null
    ) s
    where c.id = p_component;
$$;
revoke all on function private.recalc_component_rating(uuid) from public, anon, authenticated;

create function private.component_reviews_after_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.recalc_component_rating(coalesce(new.component_id, old.component_id));
  return coalesce(new, old);
end $$;

create trigger component_reviews_after_change
  after insert or update or delete on public.component_reviews
  for each row execute function private.component_reviews_after_change();

-- -----------------------------------------------------------------------------
-- builds
-- -----------------------------------------------------------------------------
create table public.builds (
  id             uuid primary key default gen_random_uuid(),
  author_id      uuid default auth.uid() references public.profiles (id) on delete cascade,
  name           text not null check (char_length(btrim(name)) between 1 and 100),
  category       text not null check (category in
                   ('whoop', 'toothpick', 'cinewhoop', '3inch', '4inch', '5inch', '6inch', '7inch', 'long_range', 'other')),
  purpose        text not null default 'freestyle' check (purpose in
                   ('freestyle', 'racing', 'cinematic', 'long_range', 'indoor', 'learning', 'other')),
  video_system   text not null default 'analog' check (video_system in
                   ('analog', 'dji_o3', 'dji_o4', 'walksnail', 'hdzero', 'other')),
  control_system text not null default 'elrs' check (control_system in
                   ('elrs', 'crossfire', 'tracer', 'ghost', 'frsky', 'other')),
  weight_g       integer check (weight_g between 1 and 20000),
  description    text check (char_length(description) <= 5000),
  est_cost_pln   numeric(10, 2),       -- liczone z części (trigger), nie edytowalne
  published_at   timestamptz,          -- null = szkic
  copied_from    uuid references public.builds (id) on delete set null,
  is_demo        boolean not null default false,
  rating_avg     numeric(3, 2),
  rating_count   integer not null default 0,
  comment_count  integer not null default 0,
  copy_count     integer not null default 0,
  hidden_at      timestamptz,
  hidden_by      uuid references auth.users (id) on delete set null,
  hidden_reason  text check (char_length(hidden_reason) <= 500),
  edited_at      timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- Przykładowe buildy (seed) nie mają autora; pozostałe muszą go mieć.
  constraint builds_author_or_demo check (author_id is not null or is_demo)
);
create index builds_list_idx on public.builds (published_at desc, id desc) where published_at is not null and hidden_at is null;
create index builds_top_idx on public.builds (rating_avg desc nulls last, rating_count desc) where published_at is not null and hidden_at is null;
create index builds_author_idx on public.builds (author_id, created_at desc);
create index builds_category_idx on public.builds (category) where published_at is not null and hidden_at is null;

alter table public.builds enable row level security;
revoke all on public.builds from anon, authenticated;
grant select on public.builds to anon, authenticated;
grant insert (id, author_id, name, category, purpose, video_system, control_system, weight_g, description, published_at)
  on public.builds to authenticated;
grant update (name, category, purpose, video_system, control_system, weight_g, description, published_at)
  on public.builds to authenticated;
grant delete on public.builds to authenticated;

create policy "builds: read published and visible"
  on public.builds for select to anon, authenticated
  using (
    (published_at is not null and hidden_at is null)
    or author_id = (select auth.uid())
    or (select private.is_staff())
  );
create policy "builds: author inserts"
  on public.builds for insert to authenticated
  with check (author_id = (select auth.uid()) and (select private.can_write()));
create policy "builds: author updates"
  on public.builds for update to authenticated
  using (author_id = (select auth.uid()) and (select private.can_write()))
  with check (author_id = (select auth.uid()));
create policy "builds: author deletes"
  on public.builds for delete to authenticated
  using (author_id = (select auth.uid()));

create function private.builds_before_write()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.author_id is not null then
      perform private.enforce_rate_limit(
        (select count(*) from public.builds b where b.author_id = new.author_id and b.created_at > now() - interval '1 day'),
        20
      );
    end if;
    new.created_at := now();
    new.updated_at := now();
    new.edited_at := null;
    new.rating_avg := null; new.rating_count := 0; new.comment_count := 0; new.copy_count := 0;
    new.est_cost_pln := null;
    new.hidden_at := null; new.hidden_by := null; new.hidden_reason := null;
    if new.published_at is not null then new.published_at := now(); end if;
    return new;
  end if;

  -- Data publikacji ustawia baza; autor może cofnąć build do szkicu.
  if new.published_at is not null and old.published_at is null then
    new.published_at := now();
  elsif new.published_at is not null then
    new.published_at := old.published_at;
  end if;
  if (new.name, new.category, new.purpose, new.video_system, new.control_system, new.weight_g, new.description)
       is distinct from
     (old.name, old.category, old.purpose, old.video_system, old.control_system, old.weight_g, old.description) then
    new.updated_at := now();
    if old.published_at is not null then new.edited_at := now(); end if;
  end if;
  return new;
end $$;

create trigger builds_before_write
  before insert or update on public.builds
  for each row execute function private.builds_before_write();

-- -----------------------------------------------------------------------------
-- build_components: części buildu (z bazy komponentów albo wpisane ręcznie).
-- -----------------------------------------------------------------------------
create table public.build_components (
  id           uuid primary key default gen_random_uuid(),
  build_id     uuid not null references public.builds (id) on delete cascade,
  slot         text not null check (slot in
                 ('frame', 'fc', 'esc', 'motors', 'props', 'camera', 'vtx', 'receiver', 'antenna', 'gps', 'battery', 'other')),
  component_id uuid references public.components (id) on delete set null,
  custom_name  text check (char_length(btrim(custom_name)) between 1 and 120),
  quantity     smallint not null default 1 check (quantity between 1 and 16),
  price_pln    numeric(10, 2) check (price_pln >= 0 and price_pln < 100000),  -- cena jednostkowa, gdy inna niż w bazie
  notes        text check (char_length(notes) <= 300),
  position     smallint not null default 0 check (position between 0 and 40),
  constraint build_components_named check (component_id is not null or custom_name is not null)
);
create index build_components_build_idx on public.build_components (build_id, position);
create index build_components_component_idx on public.build_components (component_id) where component_id is not null;

alter table public.build_components enable row level security;
revoke all on public.build_components from anon, authenticated;
grant select on public.build_components to anon, authenticated;
grant insert (build_id, slot, component_id, custom_name, quantity, price_pln, notes, position) on public.build_components to authenticated;
grant update (slot, component_id, custom_name, quantity, price_pln, notes, position) on public.build_components to authenticated;
grant delete on public.build_components to authenticated;

create policy "build_components: read with build"
  on public.build_components for select to anon, authenticated
  using (exists (select 1 from public.builds b where b.id = build_id));
create policy "build_components: author inserts"
  on public.build_components for insert to authenticated
  with check (
    (select private.can_write())
    and exists (select 1 from public.builds b where b.id = build_id and b.author_id = (select auth.uid()))
  );
create policy "build_components: author updates"
  on public.build_components for update to authenticated
  using (exists (select 1 from public.builds b where b.id = build_id and b.author_id = (select auth.uid())) and (select private.can_write()))
  with check (exists (select 1 from public.builds b where b.id = build_id and b.author_id = (select auth.uid())));
create policy "build_components: author deletes"
  on public.build_components for delete to authenticated
  using (exists (select 1 from public.builds b where b.id = build_id and b.author_id = (select auth.uid())));

create function private.build_components_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.build_components c where c.build_id = new.build_id) >= 30 then
    raise exception 'too many parts' using errcode = '22023';
  end if;
  return new;
end $$;

create trigger build_components_before_insert
  before insert on public.build_components
  for each row execute function private.build_components_before_insert();

-- Szacowany koszt: suma (cena części albo cena z bazy) × ilość. Null, gdy brak cen.
create function private.recalc_build_cost(p_build uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.builds b
    set est_cost_pln = (
      select sum(coalesce(bc.price_pln, c.price_pln) * bc.quantity)
      from public.build_components bc
      left join public.components c on c.id = bc.component_id
      where bc.build_id = p_build
    )
    where b.id = p_build;
$$;
revoke all on function private.recalc_build_cost(uuid) from public, anon, authenticated;

create function private.build_components_after_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.recalc_build_cost(old.build_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.build_id is distinct from old.build_id) then
    perform private.recalc_build_cost(new.build_id);
  end if;
  return coalesce(new, old);
end $$;

create trigger build_components_after_change
  after insert or update or delete on public.build_components
  for each row execute function private.build_components_after_change();

-- Zmiana ceny komponentu w bazie aktualizuje szacunek buildów, które go używają.
create function private.components_after_price_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_build uuid;
begin
  for v_build in select distinct build_id from public.build_components where component_id = new.id loop
    perform private.recalc_build_cost(v_build);
  end loop;
  return new;
end $$;

create trigger components_after_price_change
  after update of price_pln on public.components
  for each row when (new.price_pln is distinct from old.price_pln)
  execute function private.components_after_price_change();

-- -----------------------------------------------------------------------------
-- build_media: do 4 zdjęć (WebP/JPEG) w bucket `build-media`.
-- -----------------------------------------------------------------------------
create table public.build_media (
  id         uuid primary key default gen_random_uuid(),
  build_id   uuid not null references public.builds (id) on delete cascade,
  path       text not null unique,
  position   smallint not null default 0 check (position between 0 and 3),
  width      integer check (width between 1 and 10000),
  height     integer check (height between 1 and 10000),
  created_at timestamptz not null default now()
);
create index build_media_build_idx on public.build_media (build_id, position);

alter table public.build_media enable row level security;
revoke all on public.build_media from anon, authenticated;
grant select on public.build_media to anon, authenticated;
grant insert (build_id, path, position, width, height) on public.build_media to authenticated;
grant delete on public.build_media to authenticated;

create policy "build_media: read with build"
  on public.build_media for select to anon, authenticated
  using (exists (select 1 from public.builds b where b.id = build_id));
create policy "build_media: author adds"
  on public.build_media for insert to authenticated
  with check (
    (select private.can_write())
    and exists (select 1 from public.builds b where b.id = build_id and b.author_id = (select auth.uid()))
  );
create policy "build_media: author deletes"
  on public.build_media for delete to authenticated
  using (exists (select 1 from public.builds b where b.id = build_id and b.author_id = (select auth.uid())));

create function private.build_media_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_author uuid;
begin
  select author_id into v_author from public.builds where id = new.build_id;
  if v_author is null or (auth.uid() is not null and v_author <> auth.uid()) then
    raise exception 'media can be added only to own build' using errcode = '42501';
  end if;
  if new.path !~ ('^' || v_author::text || '/' || new.build_id::text || '/[A-Za-z0-9._-]{1,80}\.(webp|jpg)$') then
    raise exception 'image path must be <author>/<build>/<file>.webp|jpg' using errcode = '22023';
  end if;
  if (select count(*) from public.build_media m where m.build_id = new.build_id) >= 4 then
    raise exception 'too many images' using errcode = '22023';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'build-media' and o.name = new.path
      and coalesce(o.owner_id::text, o.owner::text) = v_author::text
  ) then
    raise exception 'media file not found' using errcode = '22023';
  end if;
  new.created_at := now();
  return new;
end $$;

create trigger build_media_before_insert
  before insert on public.build_media
  for each row execute function private.build_media_before_insert();

-- -----------------------------------------------------------------------------
-- build_ratings: ocena 1–5, jedna na użytkownika; nie można ocenić własnego buildu.
-- -----------------------------------------------------------------------------
create table public.build_ratings (
  build_id   uuid not null references public.builds (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  rating     smallint not null check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (build_id, user_id)
);
create index build_ratings_user_idx on public.build_ratings (user_id);

alter table public.build_ratings enable row level security;
revoke all on public.build_ratings from anon, authenticated;
grant select on public.build_ratings to anon, authenticated;
grant insert (build_id, user_id, rating) on public.build_ratings to authenticated;
grant update (rating) on public.build_ratings to authenticated;
grant delete on public.build_ratings to authenticated;

create policy "build_ratings: read with build"
  on public.build_ratings for select to anon, authenticated
  using (exists (select 1 from public.builds b where b.id = build_id));
create policy "build_ratings: user rates others' published builds"
  on public.build_ratings for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.can_write())
    and exists (
      select 1 from public.builds b
      where b.id = build_id and b.published_at is not null and b.hidden_at is null
        and b.author_id is distinct from (select auth.uid())
    )
  );
create policy "build_ratings: user updates own"
  on public.build_ratings for update to authenticated
  using (user_id = (select auth.uid()) and (select private.can_write()))
  with check (user_id = (select auth.uid()));
create policy "build_ratings: user deletes own"
  on public.build_ratings for delete to authenticated
  using (user_id = (select auth.uid()));

create function private.build_ratings_before_write()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.enforce_rate_limit(
      (select count(*) from public.build_ratings r where r.user_id = new.user_id and r.created_at > now() - interval '1 hour'),
      300
    );
    new.created_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger build_ratings_before_write
  before insert or update on public.build_ratings
  for each row execute function private.build_ratings_before_write();

-- -----------------------------------------------------------------------------
-- comments: wspólna tabela dla postów i buildów (dokładnie jeden cel).
-- -----------------------------------------------------------------------------
alter table public.comments alter column post_id drop not null;
alter table public.comments add column build_id uuid references public.builds (id) on delete cascade;
alter table public.comments add constraint comments_one_target check (num_nonnulls(post_id, build_id) = 1);
create index comments_build_idx on public.comments (build_id, created_at) where build_id is not null;
grant insert (build_id) on public.comments to authenticated;

drop policy "comments: read on visible posts" on public.comments;
create policy "comments: read on visible content"
  on public.comments for select to anon, authenticated
  using (
    (
      (post_id is not null and exists (select 1 from public.posts p where p.id = post_id))
      or (build_id is not null and exists (select 1 from public.builds b where b.id = build_id))
    )
    and (hidden_at is null or author_id = (select auth.uid()) or (select private.is_staff()))
  );

drop policy "comments: author inserts on published posts" on public.comments;
create policy "comments: author inserts on published content"
  on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (select private.can_write())
    and (
      (post_id is not null and exists (select 1 from public.posts p where p.id = post_id and p.published_at is not null and p.hidden_at is null))
      or (build_id is not null and exists (select 1 from public.builds b where b.id = build_id and b.published_at is not null and b.hidden_at is null))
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
         or v_parent.build_id is distinct from new.build_id then
        raise exception 'reply must belong to the same post' using errcode = '22023';
      end if;
      -- Odpowiedź na odpowiedź trafia pod komentarz główny.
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

-- -----------------------------------------------------------------------------
-- notifications: także buildy i oceny.
-- -----------------------------------------------------------------------------
alter table public.notifications add column build_id uuid references public.builds (id) on delete cascade;
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('follow', 'comment', 'reply', 'reaction', 'moderation', 'rating'));

drop function private.notify(uuid, uuid, text, uuid, uuid);
create function private.notify(
  p_recipient uuid, p_actor uuid, p_type text, p_post uuid, p_comment uuid, p_build uuid default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_recipient is null or p_recipient = p_actor then
    return;
  end if;
  insert into public.notifications (recipient_id, actor_id, type, post_id, comment_id, build_id)
  values (p_recipient, p_actor, p_type, p_post, p_comment, p_build);
end $$;
revoke all on function private.notify(uuid, uuid, text, uuid, uuid, uuid) from public, anon, authenticated;

create or replace function private.comments_after_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_target_author uuid;
  v_parent_author uuid;
begin
  if tg_op = 'INSERT' then
    if new.post_id is not null then
      update public.posts set comment_count = comment_count + 1 where id = new.post_id
        returning author_id into v_target_author;
    else
      update public.builds set comment_count = comment_count + 1 where id = new.build_id
        returning author_id into v_target_author;
    end if;
    if new.parent_id is not null then
      select author_id into v_parent_author from public.comments where id = new.parent_id;
      perform private.notify(v_parent_author, new.author_id, 'reply', new.post_id, new.id, new.build_id);
    end if;
    if v_target_author is distinct from v_parent_author then
      perform private.notify(v_target_author, new.author_id, 'comment', new.post_id, new.id, new.build_id);
    end if;
    return new;
  end if;
  if old.post_id is not null then
    update public.posts set comment_count = greatest(comment_count - 1, 0) where id = old.post_id;
  else
    update public.builds set comment_count = greatest(comment_count - 1, 0) where id = old.build_id;
  end if;
  return old;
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
      perform private.notify(v_comment.author_id, new.user_id, 'reaction', v_comment.post_id, new.comment_id, v_comment.build_id);
    end if;
    return new;
  end if;
  if old.post_id is not null then
    update public.posts set reaction_count = greatest(reaction_count - 1, 0) where id = old.post_id;
  end if;
  return old;
end $$;

-- Średnia ocen buildu + powiadomienie autora przy nowej ocenie.
create function private.build_ratings_after_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_build uuid := coalesce(new.build_id, old.build_id);
  v_author uuid;
begin
  update public.builds b
    set rating_avg = s.avg, rating_count = s.cnt
    from (
      select round(avg(rating)::numeric, 2) as avg, count(*)::int as cnt
      from public.build_ratings where build_id = v_build
    ) s
    where b.id = v_build
    returning b.author_id into v_author;
  if tg_op = 'INSERT' then
    perform private.notify(v_author, new.user_id, 'rating', null, null, new.build_id);
  end if;
  return coalesce(new, old);
end $$;

create trigger build_ratings_after_change
  after insert or update or delete on public.build_ratings
  for each row execute function private.build_ratings_after_change();

-- -----------------------------------------------------------------------------
-- bookmarks: posty, buildy i komponenty.
-- -----------------------------------------------------------------------------
alter table public.bookmarks add column build_id uuid references public.builds (id) on delete cascade;
alter table public.bookmarks add column component_id uuid references public.components (id) on delete cascade;
alter table public.bookmarks drop constraint bookmarks_one_target;
alter table public.bookmarks add constraint bookmarks_one_target check (num_nonnulls(post_id, build_id, component_id) = 1);
create unique index bookmarks_user_build_uq on public.bookmarks (user_id, build_id) where build_id is not null;
create unique index bookmarks_user_component_uq on public.bookmarks (user_id, component_id) where component_id is not null;
grant insert (build_id, component_id) on public.bookmarks to authenticated;

drop policy "bookmarks: insert own" on public.bookmarks;
create policy "bookmarks: insert own"
  on public.bookmarks for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      (post_id is not null and exists (select 1 from public.posts p where p.id = post_id))
      or (build_id is not null and exists (select 1 from public.builds b where b.id = build_id))
      or (component_id is not null and exists (select 1 from public.components c where c.id = component_id))
    )
  );

-- -----------------------------------------------------------------------------
-- reports: także buildy i opinie o komponentach.
-- -----------------------------------------------------------------------------
alter table public.reports add column build_id uuid references public.builds (id) on delete set null;
alter table public.reports add column review_id uuid references public.component_reviews (id) on delete set null;
alter table public.reports drop constraint reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('post', 'comment', 'profile', 'build', 'review'));
create unique index reports_open_build_uq on public.reports (reporter_id, build_id) where status = 'open' and build_id is not null;
create unique index reports_open_review_uq on public.reports (reporter_id, review_id) where status = 'open' and review_id is not null;
grant insert (build_id, review_id) on public.reports to authenticated;

drop policy "reports: user reports" on public.reports;
create policy "reports: user reports"
  on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (select private.can_write())
    and num_nonnulls(post_id, comment_id, profile_id, build_id, review_id) = 1
    and case target_type
      when 'post' then post_id is not null and exists (select 1 from public.posts p where p.id = post_id)
      when 'comment' then comment_id is not null and exists (select 1 from public.comments c where c.id = comment_id)
      when 'profile' then profile_id is not null and profile_id <> (select auth.uid())
      when 'build' then build_id is not null
        and exists (select 1 from public.builds b where b.id = build_id and b.author_id is distinct from (select auth.uid()))
      when 'review' then review_id is not null
        and exists (select 1 from public.component_reviews r where r.id = review_id and r.author_id <> (select auth.uid()))
    end
  );

-- -----------------------------------------------------------------------------
-- Kopiowanie buildu: nowy szkic użytkownika z tymi samymi częściami (bez zdjęć).
-- -----------------------------------------------------------------------------
create function public.copy_build(p_build uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_src public.builds;
  v_new uuid;
begin
  if not private.can_write() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v_src from public.builds
    where id = p_build and ((published_at is not null and hidden_at is null) or author_id = auth.uid());
  if v_src.id is null then
    raise exception 'build not found' using errcode = '22023';
  end if;
  insert into public.builds (author_id, name, category, purpose, video_system, control_system, weight_g, description, copied_from)
  values (auth.uid(), v_src.name, v_src.category, v_src.purpose, v_src.video_system, v_src.control_system,
          v_src.weight_g, v_src.description, v_src.id)
  returning id into v_new;
  insert into public.build_components (build_id, slot, component_id, custom_name, quantity, price_pln, notes, position)
    select v_new, slot, component_id, custom_name, quantity, price_pln, notes, position
    from public.build_components where build_id = v_src.id;
  if v_src.author_id is distinct from auth.uid() then
    update public.builds set copy_count = copy_count + 1 where id = v_src.id;
  end if;
  return v_new;
end $$;
revoke all on function public.copy_build(uuid) from public, anon;
grant execute on function public.copy_build(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Moderacja (RPC): staff + MFA, audyt, moderator nie rusza treści ownera.
-- -----------------------------------------------------------------------------
create function public.mod_set_build_hidden(p_build uuid, p_hidden boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.builds;
begin
  perform private.require_staff_mfa(false);
  select * into v_old from public.builds where id = p_build;
  if v_old.id is null then
    raise exception 'build not found' using errcode = '22023';
  end if;
  if not private.is_owner() and private.is_owner(v_old.author_id) then
    raise exception 'moderators cannot moderate owner content' using errcode = '42501';
  end if;
  update public.builds
    set hidden_at = case when p_hidden then now() end,
        hidden_by = case when p_hidden then auth.uid() end,
        hidden_reason = case when p_hidden then p_reason end
    where id = p_build;
  perform private.write_audit(
    case when p_hidden then 'build.hide' else 'build.unhide' end, 'builds', p_build::text,
    jsonb_build_object('hidden_at', v_old.hidden_at, 'hidden_reason', v_old.hidden_reason),
    jsonb_build_object('hidden', p_hidden, 'reason', p_reason)
  );
  if p_hidden then
    perform private.notify(v_old.author_id, null, 'moderation', null, null, p_build);
  end if;
end $$;

create function public.mod_set_review_hidden(p_review uuid, p_hidden boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.component_reviews;
begin
  perform private.require_staff_mfa(false);
  select * into v_old from public.component_reviews where id = p_review;
  if v_old.id is null then
    raise exception 'review not found' using errcode = '22023';
  end if;
  if not private.is_owner() and private.is_owner(v_old.author_id) then
    raise exception 'moderators cannot moderate owner content' using errcode = '42501';
  end if;
  update public.component_reviews
    set hidden_at = case when p_hidden then now() end,
        hidden_by = case when p_hidden then auth.uid() end,
        hidden_reason = case when p_hidden then p_reason end
    where id = p_review;
  perform private.write_audit(
    case when p_hidden then 'review.hide' else 'review.unhide' end, 'component_reviews', p_review::text,
    jsonb_build_object('hidden_at', v_old.hidden_at, 'hidden_reason', v_old.hidden_reason),
    jsonb_build_object('hidden', p_hidden, 'reason', p_reason)
  );
  if p_hidden then
    perform private.notify(v_old.author_id, null, 'moderation', null, null, null);
  end if;
end $$;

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
    perform private.notify(v_old.author_id, null, 'moderation', v_old.post_id, p_comment, v_old.build_id);
  end if;
end $$;

revoke all on function public.mod_set_build_hidden(uuid, boolean, text) from public, anon;
revoke all on function public.mod_set_review_hidden(uuid, boolean, text) from public, anon;
grant execute on function public.mod_set_build_hidden(uuid, boolean, text) to authenticated;
grant execute on function public.mod_set_review_hidden(uuid, boolean, text) to authenticated;

-- -----------------------------------------------------------------------------
-- Storage: zdjęcia buildów. Publiczny odczyt; zapis do <uid>/<własny build>/,
-- maks. 8 plików w folderze buildu i 30 plików na dobę; 2 MB na plik (WebP/JPEG po kompresji).
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('build-media', 'build-media', true, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create function private.build_media_upload_allowed(p_name text)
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
  if not exists (select 1 from public.builds b where b.id = v_parts[2]::uuid and b.author_id = auth.uid()) then
    return false;
  end if;
  if (select count(*) from storage.objects o where o.bucket_id = 'build-media' and o.name like v_parts[1] || '/' || v_parts[2] || '/%') >= 8 then
    return false;
  end if;
  if (select count(*) from storage.objects o
        where o.bucket_id = 'build-media' and o.name like v_parts[1] || '/%' and o.created_at > now() - interval '1 day') >= 30 then
    return false;
  end if;
  return true;
end $$;
revoke all on function private.build_media_upload_allowed(text) from public;
grant execute on function private.build_media_upload_allowed(text) to authenticated;

create policy "build-media: upload to own build"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'build-media' and private.build_media_upload_allowed(name));
create policy "build-media: read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'build-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "build-media: delete own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'build-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- -----------------------------------------------------------------------------
-- Kategorie komponentów (struktura, nie dane przykładowe). Pola specyfikacji
-- opisują formularz i kartę produktu; kolejne kategorie dodaje owner w panelu.
-- -----------------------------------------------------------------------------
insert into public.component_categories (slug, name_pl, name_en, icon, position, spec_fields) values
  ('frames', 'Ramy', 'Frames', 'frame', 10, '[
    {"key":"prop_size_in","type":"number","unit":"\"","label":{"pl":"Rozmiar śmigieł","en":"Prop size"}},
    {"key":"wheelbase_mm","type":"number","unit":"mm","label":{"pl":"Rozstaw osi","en":"Wheelbase"}},
    {"key":"arm_thickness_mm","type":"number","unit":"mm","label":{"pl":"Grubość ramion","en":"Arm thickness"}},
    {"key":"weight_g","type":"number","unit":"g","label":{"pl":"Masa","en":"Weight"}},
    {"key":"material","type":"text","label":{"pl":"Materiał","en":"Material"}}]'),
  ('motors', 'Silniki', 'Motors', 'motor', 20, '[
    {"key":"stator","type":"text","label":{"pl":"Rozmiar stojana","en":"Stator size"}},
    {"key":"kv","type":"number","unit":"KV","label":{"pl":"KV","en":"KV"}},
    {"key":"cells","type":"text","label":{"pl":"Zalecane ogniwa","en":"Recommended cells"}},
    {"key":"weight_g","type":"number","unit":"g","label":{"pl":"Masa","en":"Weight"}},
    {"key":"mount","type":"text","label":{"pl":"Mocowanie","en":"Mount"}}]'),
  ('flight-controllers', 'Kontrolery lotu', 'Flight controllers', 'chip', 30, '[
    {"key":"mcu","type":"text","label":{"pl":"Procesor","en":"MCU"}},
    {"key":"mount","type":"text","label":{"pl":"Rozstaw otworów","en":"Mounting pattern"}},
    {"key":"input_cells","type":"text","label":{"pl":"Zasilanie","en":"Input voltage"}},
    {"key":"aio","type":"boolean","label":{"pl":"AIO (z ESC)","en":"AIO (with ESC)"}},
    {"key":"blackbox","type":"boolean","label":{"pl":"Blackbox","en":"Blackbox"}}]'),
  ('esc', 'ESC', 'ESCs', 'zap', 40, '[
    {"key":"current_a","type":"number","unit":"A","label":{"pl":"Prąd ciągły","en":"Continuous current"}},
    {"key":"input_cells","type":"text","label":{"pl":"Zasilanie","en":"Input voltage"}},
    {"key":"mount","type":"text","label":{"pl":"Rozstaw otworów","en":"Mounting pattern"}},
    {"key":"firmware","type":"text","label":{"pl":"Firmware","en":"Firmware"}}]'),
  ('props', 'Śmigła', 'Props', 'fan', 50, '[
    {"key":"size_in","type":"number","unit":"\"","label":{"pl":"Średnica","en":"Diameter"}},
    {"key":"pitch_in","type":"number","unit":"\"","label":{"pl":"Skok","en":"Pitch"}},
    {"key":"blades","type":"number","label":{"pl":"Liczba łopat","en":"Blades"}},
    {"key":"weight_g","type":"number","unit":"g","label":{"pl":"Masa (szt.)","en":"Weight (each)"}}]'),
  ('cameras', 'Kamery', 'Cameras', 'camera', 60, '[
    {"key":"video_system","type":"text","label":{"pl":"System wideo","en":"Video system"}},
    {"key":"size","type":"text","label":{"pl":"Rozmiar","en":"Size"}},
    {"key":"fov_deg","type":"number","unit":"°","label":{"pl":"Kąt widzenia","en":"Field of view"}},
    {"key":"weight_g","type":"number","unit":"g","label":{"pl":"Masa","en":"Weight"}}]'),
  ('vtx', 'Nadajniki wideo (VTX)', 'Video transmitters (VTX)', 'radio-tower', 70, '[
    {"key":"video_system","type":"text","label":{"pl":"System wideo","en":"Video system"}},
    {"key":"max_power_mw","type":"number","unit":"mW","label":{"pl":"Maks. moc","en":"Max power"}},
    {"key":"mount","type":"text","label":{"pl":"Rozstaw otworów","en":"Mounting pattern"}},
    {"key":"weight_g","type":"number","unit":"g","label":{"pl":"Masa","en":"Weight"}}]'),
  ('receivers', 'Odbiorniki RC', 'RC receivers', 'radio', 80, '[
    {"key":"protocol","type":"text","label":{"pl":"Protokół","en":"Protocol"}},
    {"key":"frequency","type":"text","label":{"pl":"Pasmo","en":"Band"}},
    {"key":"telemetry","type":"boolean","label":{"pl":"Telemetria","en":"Telemetry"}},
    {"key":"weight_g","type":"number","unit":"g","label":{"pl":"Masa","en":"Weight"}}]'),
  ('antennas', 'Anteny', 'Antennas', 'antenna', 90, '[
    {"key":"frequency","type":"text","label":{"pl":"Pasmo","en":"Band"}},
    {"key":"connector","type":"text","label":{"pl":"Złącze","en":"Connector"}},
    {"key":"polarization","type":"text","label":{"pl":"Polaryzacja","en":"Polarization"}},
    {"key":"gain_dbi","type":"number","unit":"dBi","label":{"pl":"Zysk","en":"Gain"}}]'),
  ('gps', 'Moduły GPS', 'GPS modules', 'satellite', 100, '[
    {"key":"compass","type":"boolean","label":{"pl":"Kompas","en":"Compass"}},
    {"key":"constellations","type":"text","label":{"pl":"Systemy satelitarne","en":"Constellations"}},
    {"key":"weight_g","type":"number","unit":"g","label":{"pl":"Masa","en":"Weight"}}]'),
  ('batteries', 'Baterie', 'Batteries', 'battery', 110, '[
    {"key":"cells","type":"number","unit":"S","label":{"pl":"Liczba ogniw","en":"Cells"}},
    {"key":"capacity_mah","type":"number","unit":"mAh","label":{"pl":"Pojemność","en":"Capacity"}},
    {"key":"chemistry","type":"text","label":{"pl":"Chemia","en":"Chemistry"}},
    {"key":"c_rating","type":"number","unit":"C","label":{"pl":"Wydajność prądowa","en":"C rating"}},
    {"key":"connector","type":"text","label":{"pl":"Złącze","en":"Connector"}},
    {"key":"weight_g","type":"number","unit":"g","label":{"pl":"Masa","en":"Weight"}}]'),
  ('goggles', 'Gogle', 'Goggles', 'glasses', 120, '[
    {"key":"video_system","type":"text","label":{"pl":"System wideo","en":"Video system"}},
    {"key":"display","type":"text","label":{"pl":"Wyświetlacz","en":"Display"}},
    {"key":"weight_g","type":"number","unit":"g","label":{"pl":"Masa","en":"Weight"}}]'),
  ('radios', 'Aparatury', 'Radios', 'gamepad', 130, '[
    {"key":"protocol","type":"text","label":{"pl":"Protokół","en":"Protocol"}},
    {"key":"gimbals","type":"text","label":{"pl":"Drążki","en":"Gimbals"}},
    {"key":"form_factor","type":"text","label":{"pl":"Forma","en":"Form factor"}}]'),
  ('chargers', 'Ładowarki', 'Chargers', 'plug', 140, '[
    {"key":"channels","type":"number","label":{"pl":"Liczba kanałów","en":"Channels"}},
    {"key":"max_power_w","type":"number","unit":"W","label":{"pl":"Moc ładowania","en":"Charge power"}},
    {"key":"input","type":"text","label":{"pl":"Zasilanie","en":"Input"}}]'),
  ('accessories', 'Akcesoria', 'Accessories', 'package', 150, '[
    {"key":"type","type":"text","label":{"pl":"Rodzaj","en":"Type"}}]');
