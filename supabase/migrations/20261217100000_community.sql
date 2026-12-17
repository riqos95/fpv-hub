-- =============================================================================
-- FPV HUB, Etap 3: społeczność
--   posts (+ post_media), comments (z odpowiedziami), reactions, follows,
--   bookmarks, reports, notifications, bucket `post-media`.
-- Zasady:
--   * RLS na każdej tabeli; zapis tylko własnych treści, zablokowani nie piszą.
--   * Liczniki, ukrycie przez moderację i znaczniki czasu nie są edytowalne
--     przez użytkownika (uprawnienia kolumnowe + triggery).
--   * Limity częstotliwości zapisu w triggerach (rate limiting bez płatnych usług).
--   * Powiadomienia tworzą wyłącznie triggery (SECURITY DEFINER).
--   * Moderacja (ukrywanie, obsługa zgłoszeń) przez RPC: rola staff + MFA (aal2), audyt.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Limit częstotliwości: liczy wiersze użytkownika w oknie czasu.
-- Błąd ma stały kod P0429 i komunikat 'rate_limited', mapowany w aplikacji.
-- -----------------------------------------------------------------------------
create function private.enforce_rate_limit(p_recent bigint, p_max int)
returns void
language plpgsql set search_path = ''
as $$
begin
  if p_recent >= p_max then
    raise exception 'rate_limited' using errcode = 'P0429';
  end if;
end $$;

-- Pisać mogą tylko zalogowani, niezablokowani użytkownicy.
create function private.can_write()
returns boolean
language sql stable security definer set search_path = ''
as $$ select auth.uid() is not null and not private.is_banned() $$;

-- -----------------------------------------------------------------------------
-- posts
-- -----------------------------------------------------------------------------
create table public.posts (
  id             uuid primary key default gen_random_uuid(),
  author_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  category       text not null default 'discussion'
                   check (category in ('discussion', 'question', 'flight', 'build', 'tips', 'news')),
  body           text not null check (char_length(btrim(body)) between 1 and 5000),
  published_at   timestamptz,          -- null = szkic (widoczny tylko dla autora, np. w trakcie wysyłania mediów)
  edited_at      timestamptz,
  comment_count  integer not null default 0,
  reaction_count integer not null default 0,
  hidden_at      timestamptz,          -- ukryty przez moderację
  hidden_by      uuid references auth.users (id) on delete set null,
  hidden_reason  text check (char_length(hidden_reason) <= 500),
  created_at     timestamptz not null default now()
);
create index posts_feed_idx on public.posts (published_at desc, id desc) where published_at is not null and hidden_at is null;
create index posts_author_idx on public.posts (author_id, published_at desc);
create index posts_category_idx on public.posts (category, published_at desc) where published_at is not null and hidden_at is null;

alter table public.posts enable row level security;
revoke all on public.posts from anon, authenticated;
grant select on public.posts to anon, authenticated;
grant insert (author_id, category, body, published_at) on public.posts to authenticated;
grant update (category, body, published_at) on public.posts to authenticated;
grant delete on public.posts to authenticated;

create policy "posts: read published and visible"
  on public.posts for select to anon, authenticated
  using (
    (published_at is not null and hidden_at is null)
    or author_id = (select auth.uid())
    or (select private.is_staff())
  );

create policy "posts: author inserts"
  on public.posts for insert to authenticated
  with check (author_id = (select auth.uid()) and (select private.can_write()));

create policy "posts: author updates"
  on public.posts for update to authenticated
  using (author_id = (select auth.uid()) and (select private.can_write()))
  with check (author_id = (select auth.uid()));

create policy "posts: author deletes"
  on public.posts for delete to authenticated
  using (author_id = (select auth.uid()));

create function private.posts_before_write()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.enforce_rate_limit(
      (select count(*) from public.posts p where p.author_id = new.author_id and p.created_at > now() - interval '1 hour'),
      10
    );
    new.created_at := now();
    new.comment_count := 0;
    new.reaction_count := 0;
    new.hidden_at := null; new.hidden_by := null; new.hidden_reason := null;
    new.edited_at := null;
    if new.published_at is not null then new.published_at := now(); end if;
    return new;
  end if;

  -- UPDATE: publikacja tylko raz (null -> teraz), potem data się nie zmienia.
  if old.published_at is not null then
    new.published_at := old.published_at;
  elsif new.published_at is not null then
    new.published_at := now();
  end if;
  if old.published_at is not null and (new.body is distinct from old.body or new.category is distinct from old.category) then
    new.edited_at := now();
  end if;
  return new;
end $$;

create trigger posts_before_write
  before insert or update on public.posts
  for each row execute function private.posts_before_write();

-- -----------------------------------------------------------------------------
-- post_media: zdjęcia (do 4) i jeden film na post; pliki w bucket `post-media`
-- pod ścieżką <autor>/<post>/<nazwa>.
-- -----------------------------------------------------------------------------
create table public.post_media (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts (id) on delete cascade,
  kind       text not null check (kind in ('image', 'video')),
  path       text not null unique,
  position   smallint not null default 0 check (position between 0 and 4),
  width      integer check (width between 1 and 10000),
  height     integer check (height between 1 and 10000),
  created_at timestamptz not null default now()
);
create index post_media_post_idx on public.post_media (post_id, position);

alter table public.post_media enable row level security;
revoke all on public.post_media from anon, authenticated;
grant select on public.post_media to anon, authenticated;
grant insert (post_id, kind, path, position, width, height) on public.post_media to authenticated;
grant delete on public.post_media to authenticated;

-- Widoczność jak posta (podzapytanie podlega RLS tabeli posts).
create policy "post_media: read with post"
  on public.post_media for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));

create policy "post_media: author adds to own draft"
  on public.post_media for insert to authenticated
  with check (
    (select private.can_write())
    and exists (
      select 1 from public.posts p
      where p.id = post_id and p.author_id = (select auth.uid()) and p.published_at is null
    )
  );

create policy "post_media: author deletes"
  on public.post_media for delete to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid())));

create function private.post_media_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_author uuid;
  v_max int;
begin
  select author_id into v_author from public.posts
    where id = new.post_id and published_at is null;
  -- Triggery działają przed RLS: tu też odmawiamy dla cudzych i opublikowanych postów.
  if v_author is null or (auth.uid() is not null and v_author <> auth.uid()) then
    raise exception 'media can be added only to own draft' using errcode = '42501';
  end if;
  if new.path !~ ('^' || v_author::text || '/' || new.post_id::text || '/[A-Za-z0-9._-]{1,80}$') then
    raise exception 'media path must be <author>/<post>/<file>' using errcode = '22023';
  end if;
  if new.kind = 'image' and new.path !~ '\.webp$' then
    raise exception 'images must be webp' using errcode = '22023';
  end if;
  if new.kind = 'video' and new.path !~ '\.(mp4|webm|mov)$' then
    raise exception 'video must be mp4, webm or mov' using errcode = '22023';
  end if;
  v_max := case new.kind when 'image' then 4 else 1 end;
  if (select count(*) from public.post_media m where m.post_id = new.post_id and m.kind = new.kind) >= v_max then
    raise exception 'too many media of this kind' using errcode = '22023';
  end if;
  -- Plik musi istnieć w storage i należeć do autora.
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'post-media' and o.name = new.path
      and coalesce(o.owner_id::text, o.owner::text) = v_author::text
  ) then
    raise exception 'media file not found' using errcode = '22023';
  end if;
  new.created_at := now();
  return new;
end $$;

create trigger post_media_before_insert
  before insert on public.post_media
  for each row execute function private.post_media_before_insert();

-- -----------------------------------------------------------------------------
-- comments (odpowiedzi jednopoziomowe: parent_id wskazuje komentarz główny)
-- -----------------------------------------------------------------------------
create table public.comments (
  id            uuid primary key default gen_random_uuid(),
  post_id       uuid not null references public.posts (id) on delete cascade,
  author_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  parent_id     uuid references public.comments (id) on delete cascade,
  body          text not null check (char_length(btrim(body)) between 1 and 2000),
  edited_at     timestamptz,
  hidden_at     timestamptz,
  hidden_by     uuid references auth.users (id) on delete set null,
  hidden_reason text check (char_length(hidden_reason) <= 500),
  created_at    timestamptz not null default now()
);
create index comments_post_idx on public.comments (post_id, created_at);
create index comments_parent_idx on public.comments (parent_id);
create index comments_author_idx on public.comments (author_id);

alter table public.comments enable row level security;
revoke all on public.comments from anon, authenticated;
grant select on public.comments to anon, authenticated;
grant insert (id, post_id, author_id, parent_id, body) on public.comments to authenticated;
grant update (body) on public.comments to authenticated;
grant delete on public.comments to authenticated;

create policy "comments: read on visible posts"
  on public.comments for select to anon, authenticated
  using (
    exists (select 1 from public.posts p where p.id = post_id)
    and (hidden_at is null or author_id = (select auth.uid()) or (select private.is_staff()))
  );

create policy "comments: author inserts on published posts"
  on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (select private.can_write())
    and exists (select 1 from public.posts p where p.id = post_id and p.published_at is not null and p.hidden_at is null)
  );

create policy "comments: author updates"
  on public.comments for update to authenticated
  using (author_id = (select auth.uid()) and (select private.can_write()))
  with check (author_id = (select auth.uid()));

create policy "comments: author deletes"
  on public.comments for delete to authenticated
  using (author_id = (select auth.uid()));

create function private.comments_before_write()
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
      if v_parent.id is null or v_parent.post_id <> new.post_id then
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

create trigger comments_before_write
  before insert or update on public.comments
  for each row execute function private.comments_before_write();

-- -----------------------------------------------------------------------------
-- reactions: jedna reakcja użytkownika na post albo komentarz (można zmienić rodzaj).
-- -----------------------------------------------------------------------------
create table public.reactions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  post_id    uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  kind       text not null check (kind in ('like', 'fire', 'wow', 'helpful')),
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, comment_id) = 1)
);
create unique index reactions_user_post_uq on public.reactions (user_id, post_id) where post_id is not null;
create unique index reactions_user_comment_uq on public.reactions (user_id, comment_id) where comment_id is not null;
create index reactions_post_idx on public.reactions (post_id) where post_id is not null;
create index reactions_comment_idx on public.reactions (comment_id) where comment_id is not null;

alter table public.reactions enable row level security;
revoke all on public.reactions from anon, authenticated;
grant select on public.reactions to anon, authenticated;
grant insert (user_id, post_id, comment_id, kind) on public.reactions to authenticated;
grant update (kind) on public.reactions to authenticated;
grant delete on public.reactions to authenticated;

-- Reakcje są publiczne (liczniki per rodzaj), ale tylko dla widocznych treści.
create policy "reactions: read on visible content"
  on public.reactions for select to anon, authenticated
  using (
    (post_id is not null and exists (select 1 from public.posts p where p.id = post_id))
    or (comment_id is not null and exists (select 1 from public.comments c where c.id = comment_id))
  );

create policy "reactions: user inserts own on published content"
  on public.reactions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.can_write())
    and (
      (post_id is not null and exists (select 1 from public.posts p where p.id = post_id and p.published_at is not null and p.hidden_at is null))
      or (comment_id is not null and exists (select 1 from public.comments c where c.id = comment_id and c.hidden_at is null))
    )
  );

create policy "reactions: user updates own"
  on public.reactions for update to authenticated
  using (user_id = (select auth.uid()) and (select private.can_write()))
  with check (user_id = (select auth.uid()));

create policy "reactions: user deletes own"
  on public.reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create function private.reactions_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.enforce_rate_limit(
    (select count(*) from public.reactions r where r.user_id = new.user_id and r.created_at > now() - interval '1 hour'),
    300
  );
  new.created_at := now();
  return new;
end $$;

create trigger reactions_before_insert
  before insert on public.reactions
  for each row execute function private.reactions_before_insert();

-- -----------------------------------------------------------------------------
-- follows
-- -----------------------------------------------------------------------------
create table public.follows (
  follower_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id, created_at desc);

alter table public.follows enable row level security;
revoke all on public.follows from anon, authenticated;
grant select on public.follows to anon, authenticated;
grant insert (follower_id, followee_id) on public.follows to authenticated;
grant delete on public.follows to authenticated;

create policy "follows: public read"
  on public.follows for select to anon, authenticated
  using (true);

create policy "follows: user follows as self"
  on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and (select private.can_write()));

create policy "follows: user unfollows as self"
  on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()));

create function private.follows_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.enforce_rate_limit(
    (select count(*) from public.follows f where f.follower_id = new.follower_id and f.created_at > now() - interval '1 hour'),
    100
  );
  new.created_at := now();
  return new;
end $$;

create trigger follows_before_insert
  before insert on public.follows
  for each row execute function private.follows_before_insert();

-- -----------------------------------------------------------------------------
-- bookmarks (zapisane materiały). Kolejne typy (buildy, artykuły) dojdą
-- w następnych etapach jako kolejne kolumny z warunkiem "dokładnie jeden cel".
-- -----------------------------------------------------------------------------
create table public.bookmarks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  post_id    uuid references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint bookmarks_one_target check (num_nonnulls(post_id) = 1)
);
create unique index bookmarks_user_post_uq on public.bookmarks (user_id, post_id) where post_id is not null;
create index bookmarks_user_idx on public.bookmarks (user_id, created_at desc);

alter table public.bookmarks enable row level security;
revoke all on public.bookmarks from anon, authenticated;
grant select on public.bookmarks to authenticated;
grant insert (user_id, post_id) on public.bookmarks to authenticated;
grant delete on public.bookmarks to authenticated;

create policy "bookmarks: own only"
  on public.bookmarks for select to authenticated
  using (user_id = (select auth.uid()));

create policy "bookmarks: insert own"
  on public.bookmarks for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id));

create policy "bookmarks: delete own"
  on public.bookmarks for delete to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- reports (zgłoszenia treści). Obsługa w panelu moderacji (RPC poniżej).
-- -----------------------------------------------------------------------------
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid default auth.uid() references public.profiles (id) on delete set null,
  target_type text not null check (target_type in ('post', 'comment', 'profile')),
  post_id     uuid references public.posts (id) on delete set null,
  comment_id  uuid references public.comments (id) on delete set null,
  profile_id  uuid references public.profiles (id) on delete set null,
  reason      text not null check (reason in ('spam', 'abuse', 'nsfw', 'dangerous', 'illegal', 'misinformation', 'other')),
  details     text check (char_length(details) <= 1000),
  status      text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  handled_by  uuid references auth.users (id) on delete set null,
  handled_at  timestamptz,
  resolution  text check (char_length(resolution) <= 500),
  created_at  timestamptz not null default now()
);
create index reports_status_idx on public.reports (status, created_at desc);
create unique index reports_open_post_uq on public.reports (reporter_id, post_id) where status = 'open' and post_id is not null;
create unique index reports_open_comment_uq on public.reports (reporter_id, comment_id) where status = 'open' and comment_id is not null;
create unique index reports_open_profile_uq on public.reports (reporter_id, profile_id) where status = 'open' and profile_id is not null;

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
grant insert (reporter_id, target_type, post_id, comment_id, profile_id, reason, details) on public.reports to authenticated;

create policy "reports: reporter or staff read"
  on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select private.is_staff()));

create policy "reports: user reports"
  on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (select private.can_write())
    and case target_type
      when 'post' then post_id is not null and comment_id is null and profile_id is null
        and exists (select 1 from public.posts p where p.id = post_id)
      when 'comment' then comment_id is not null and post_id is null and profile_id is null
        and exists (select 1 from public.comments c where c.id = comment_id)
      when 'profile' then profile_id is not null and post_id is null and comment_id is null
        and profile_id <> (select auth.uid())
    end
  );

create function private.reports_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.enforce_rate_limit(
    (select count(*) from public.reports r where r.reporter_id = new.reporter_id and r.created_at > now() - interval '1 day'),
    20
  );
  new.status := 'open';
  new.handled_by := null; new.handled_at := null; new.resolution := null;
  new.created_at := now();
  return new;
end $$;

create trigger reports_before_insert
  before insert on public.reports
  for each row execute function private.reports_before_insert();

-- -----------------------------------------------------------------------------
-- notifications: tworzone wyłącznie przez triggery.
-- -----------------------------------------------------------------------------
create table public.notifications (
  id           bigint generated always as identity primary key,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id     uuid references public.profiles (id) on delete cascade,
  type         text not null check (type in ('follow', 'comment', 'reply', 'reaction', 'moderation')),
  post_id      uuid references public.posts (id) on delete cascade,
  comment_id   uuid references public.comments (id) on delete cascade,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index notifications_unread_idx on public.notifications (recipient_id) where read_at is null;

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "notifications: recipient reads"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
create policy "notifications: recipient marks read"
  on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));
create policy "notifications: recipient deletes"
  on public.notifications for delete to authenticated
  using (recipient_id = (select auth.uid()));

create function private.notify(p_recipient uuid, p_actor uuid, p_type text, p_post uuid, p_comment uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_recipient is null or p_recipient = p_actor then
    return;
  end if;
  insert into public.notifications (recipient_id, actor_id, type, post_id, comment_id)
  values (p_recipient, p_actor, p_type, p_post, p_comment);
end $$;
revoke all on function private.notify(uuid, uuid, text, uuid, uuid) from public, anon, authenticated;

-- Komentarz: licznik + powiadomienia (autor posta, autor komentarza nadrzędnego).
create function private.comments_after_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_post_author uuid;
  v_parent_author uuid;
begin
  if tg_op = 'INSERT' then
    update public.posts set comment_count = comment_count + 1 where id = new.post_id
      returning author_id into v_post_author;
    if new.parent_id is not null then
      select author_id into v_parent_author from public.comments where id = new.parent_id;
      perform private.notify(v_parent_author, new.author_id, 'reply', new.post_id, new.id);
    end if;
    if v_post_author is distinct from v_parent_author then
      perform private.notify(v_post_author, new.author_id, 'comment', new.post_id, new.id);
    end if;
    return new;
  end if;
  update public.posts set comment_count = greatest(comment_count - 1, 0) where id = old.post_id;
  return old;
end $$;

create trigger comments_after_change
  after insert or delete on public.comments
  for each row execute function private.comments_after_change();

-- Reakcja: licznik na poście + powiadomienie przy pierwszej reakcji.
create function private.reactions_after_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_recipient uuid;
begin
  if tg_op = 'INSERT' then
    if new.post_id is not null then
      update public.posts set reaction_count = reaction_count + 1 where id = new.post_id
        returning author_id into v_recipient;
      perform private.notify(v_recipient, new.user_id, 'reaction', new.post_id, null);
    else
      select author_id into v_recipient from public.comments where id = new.comment_id;
      perform private.notify(v_recipient, new.user_id, 'reaction',
        (select post_id from public.comments where id = new.comment_id), new.comment_id);
    end if;
    return new;
  end if;
  if old.post_id is not null then
    update public.posts set reaction_count = greatest(reaction_count - 1, 0) where id = old.post_id;
  end if;
  return old;
end $$;

create trigger reactions_after_change
  after insert or delete on public.reactions
  for each row execute function private.reactions_after_change();

create function private.follows_after_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.notify(new.followee_id, new.follower_id, 'follow', null, null);
  return new;
end $$;

create trigger follows_after_insert
  after insert on public.follows
  for each row execute function private.follows_after_insert();

-- -----------------------------------------------------------------------------
-- Moderacja (RPC): staff + MFA, wpis w audit logu. Moderator nie rusza treści ownera.
-- -----------------------------------------------------------------------------
create function public.mod_set_post_hidden(p_post uuid, p_hidden boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.posts;
begin
  perform private.require_staff_mfa(false);
  select * into v_old from public.posts where id = p_post;
  if v_old.id is null then
    raise exception 'post not found' using errcode = '22023';
  end if;
  if not private.is_owner() and private.is_owner(v_old.author_id) then
    raise exception 'moderators cannot moderate owner content' using errcode = '42501';
  end if;
  update public.posts
    set hidden_at = case when p_hidden then now() end,
        hidden_by = case when p_hidden then auth.uid() end,
        hidden_reason = case when p_hidden then p_reason end
    where id = p_post;
  perform private.write_audit(
    case when p_hidden then 'post.hide' else 'post.unhide' end, 'posts', p_post::text,
    jsonb_build_object('hidden_at', v_old.hidden_at, 'hidden_reason', v_old.hidden_reason),
    jsonb_build_object('hidden', p_hidden, 'reason', p_reason)
  );
  if p_hidden then
    perform private.notify(v_old.author_id, null, 'moderation', p_post, null);
  end if;
end $$;

create function public.mod_set_comment_hidden(p_comment uuid, p_hidden boolean, p_reason text default null)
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
    perform private.notify(v_old.author_id, null, 'moderation', v_old.post_id, p_comment);
  end if;
end $$;

create function public.mod_resolve_report(p_report uuid, p_status text, p_resolution text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.reports;
begin
  perform private.require_staff_mfa(false);
  if p_status not in ('resolved', 'dismissed', 'open') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  select * into v_old from public.reports where id = p_report;
  if v_old.id is null then
    raise exception 'report not found' using errcode = '22023';
  end if;
  update public.reports
    set status = p_status,
        handled_by = case when p_status = 'open' then null else auth.uid() end,
        handled_at = case when p_status = 'open' then null else now() end,
        resolution = p_resolution
    where id = p_report;
  perform private.write_audit(
    'report.' || p_status, 'reports', p_report::text,
    jsonb_build_object('status', v_old.status), jsonb_build_object('status', p_status, 'resolution', p_resolution)
  );
end $$;

revoke all on function public.mod_set_post_hidden(uuid, boolean, text) from public, anon;
revoke all on function public.mod_set_comment_hidden(uuid, boolean, text) from public, anon;
revoke all on function public.mod_resolve_report(uuid, text, text) from public, anon;
grant execute on function public.mod_set_post_hidden(uuid, boolean, text) to authenticated;
grant execute on function public.mod_set_comment_hidden(uuid, boolean, text) to authenticated;
grant execute on function public.mod_resolve_report(uuid, text, text) to authenticated;

revoke all on function private.enforce_rate_limit(bigint, int) from public;
revoke all on function private.can_write() from public;
grant execute on function private.enforce_rate_limit(bigint, int) to anon, authenticated, service_role;
grant execute on function private.can_write() to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Storage: media postów. Publiczny odczyt; zapis tylko do <uid>/<własny szkic>/,
-- maks. 5 plików na post i 30 plików na dobę. Limit pliku 20 MB (filmy);
-- zdjęcia są kompresowane w przeglądarce do WebP (do ~1 MB).
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-media', 'post-media', true, 20971520,
        array['image/webp', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create function private.post_media_upload_allowed(p_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_name);
  v_post uuid;
begin
  if auth.uid() is null or private.is_banned() or array_length(v_parts, 1) <> 2 then
    return false;
  end if;
  if v_parts[1] <> auth.uid()::text or v_parts[2] !~ '^[0-9a-f-]{36}$' then
    return false;
  end if;
  v_post := v_parts[2]::uuid;
  if not exists (select 1 from public.posts p where p.id = v_post and p.author_id = auth.uid() and p.published_at is null) then
    return false;
  end if;
  if (select count(*) from storage.objects o where o.bucket_id = 'post-media' and o.name like v_parts[1] || '/' || v_parts[2] || '/%') >= 5 then
    return false;
  end if;
  if (select count(*) from storage.objects o
        where o.bucket_id = 'post-media' and o.name like v_parts[1] || '/%' and o.created_at > now() - interval '1 day') >= 30 then
    return false;
  end if;
  return true;
end $$;
revoke all on function private.post_media_upload_allowed(text) from public;
grant execute on function private.post_media_upload_allowed(text) to authenticated;

create policy "post-media: upload to own draft"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'post-media' and private.post_media_upload_allowed(name));

create policy "post-media: read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "post-media: delete own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
