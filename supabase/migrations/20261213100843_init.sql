-- Go-Tos v1 schema
-- Lists of places per city, voted on twice (the list, and each entry), with
-- follows, saves, copies and comments. Place data comes from Google Places
-- (New): we keep the place_id forever and treat every other Google field as
-- a cache that is refreshed (or dropped) within 30 days.

create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists citext with schema extensions;

set search_path = public, extensions;

-- ---------------------------------------------------------------------------
-- Cities
-- ---------------------------------------------------------------------------
create table public.cities (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null,
  region      text,
  country     text not null,
  tagline     text,
  center      extensions.geography(Point, 4326) not null,
  radius_m    integer not null default 40000,
  is_launched boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  username      extensions.citext not null unique
                  check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  display_name  text not null check (char_length(display_name) between 1 and 60),
  bio           text check (char_length(bio) <= 280),
  avatar_url    text,
  home_city_id  uuid references public.cities (id) on delete set null,
  created_at    timestamptz not null default now()
);

-- Create a profile for every new auth user. The username is derived from the
-- email (or OAuth metadata) and made unique; users can change it in settings.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  base text;
  candidate text;
  n int := 0;
begin
  base := lower(regexp_replace(
    coalesce(new.raw_user_meta_data ->> 'user_name',
             new.raw_user_meta_data ->> 'preferred_username',
             split_part(coalesce(new.email, ''), '@', 1),
             'maker'),
    '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(base) < 3 then base := base || 'maker'; end if;
  base := left(base, 18);
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate) loop
    n := n + 1;
    candidate := base || floor(random() * 10000)::int::text;
    if n > 20 then candidate := 'maker' || substr(md5(new.id::text), 1, 8); exit; end if;
  end loop;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    candidate,
    left(coalesce(new.raw_user_meta_data ->> 'full_name',
                  new.raw_user_meta_data ->> 'name',
                  candidate), 60),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Places
-- ---------------------------------------------------------------------------
-- google_place_id may be stored indefinitely. Everything in the "cache"
-- columns is Google content and must be refreshed within 30 days
-- (see /api/cron/refresh-places). source = 'overture' rows are open data and
-- have no such limit.
create table public.places (
  id               uuid primary key default gen_random_uuid(),
  source           text not null default 'google' check (source in ('google', 'overture', 'manual')),
  google_place_id  text unique,
  overture_id      text unique,
  city_id          uuid references public.cities (id) on delete set null,
  -- cache columns
  name             text not null,
  address          text,
  neighborhood     text,
  primary_type     text,
  price_level      smallint check (price_level between 0 and 4),
  location         extensions.geography(Point, 4326),
  maps_uri         text,
  fetched_at       timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  check (google_place_id is not null or overture_id is not null or source = 'manual')
);
create index places_location_idx on public.places using gist (location);
create index places_name_trgm_idx on public.places using gin (name extensions.gin_trgm_ops);
create index places_fetched_at_idx on public.places (fetched_at) where source = 'google';

-- ---------------------------------------------------------------------------
-- Lists and entries
-- ---------------------------------------------------------------------------
create table public.lists (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  owner_id      uuid not null references public.profiles (id) on delete cascade,
  city_id       uuid not null references public.cities (id) on delete restrict,
  title         text not null check (char_length(title) between 3 and 120),
  description   text check (char_length(description) <= 1000),
  tags          text[] not null default '{}' check (cardinality(tags) <= 6),
  is_public     boolean not null default false,
  is_anchor     boolean not null default false,
  copied_from   uuid references public.lists (id) on delete set null,
  upvotes       integer not null default 0,
  downvotes     integer not null default 0,
  score         integer generated always as (upvotes - downvotes) stored,
  entry_count   integer not null default 0,
  comment_count integer not null default 0,
  save_count    integer not null default 0,
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index lists_city_score_idx on public.lists (city_id, score desc) where is_public;
create index lists_owner_idx on public.lists (owner_id, updated_at desc);
create index lists_published_idx on public.lists (published_at desc) where is_public;
create index lists_tags_idx on public.lists using gin (tags);
create index lists_title_trgm_idx on public.lists using gin (title extensions.gin_trgm_ops);

create table public.list_entries (
  id         uuid primary key default gen_random_uuid(),
  list_id    uuid not null references public.lists (id) on delete cascade,
  place_id   uuid not null references public.places (id) on delete restrict,
  position   integer not null,
  note       text check (char_length(note) <= 280 and note !~ E'[\\n\\r]'),
  upvotes    integer not null default 0,
  downvotes  integer not null default 0,
  score      integer generated always as (upvotes - downvotes) stored,
  -- "Flagged off" by the community: at least 5 more downs than ups and more
  -- than 60% of votes down. Flagged entries stay visible, collapsed.
  is_flagged boolean generated always as (
    downvotes - upvotes >= 5 and downvotes * 10 > (upvotes + downvotes) * 6
  ) stored,
  added_at   timestamptz not null default now(),
  unique (list_id, place_id)
);
create index list_entries_list_idx on public.list_entries (list_id, position);
create index list_entries_place_idx on public.list_entries (place_id);

-- ---------------------------------------------------------------------------
-- Social: votes, follows, saves, comments
-- ---------------------------------------------------------------------------
create table public.list_votes (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  list_id    uuid not null references public.lists (id) on delete cascade,
  value      smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (user_id, list_id)
);
create index list_votes_list_idx on public.list_votes (list_id);

create table public.entry_votes (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  entry_id   uuid not null references public.list_entries (id) on delete cascade,
  value      smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (user_id, entry_id)
);
create index entry_votes_entry_idx on public.entry_votes (entry_id);

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

create table public.saves (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  list_id    uuid not null references public.lists (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, list_id)
);
create index saves_list_idx on public.saves (list_id);

create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  list_id    uuid not null references public.lists (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index comments_list_idx on public.comments (list_id, created_at);

-- ---------------------------------------------------------------------------
-- Counter maintenance (security definer so voters can't write counters)
-- ---------------------------------------------------------------------------
create or replace function public.tg_list_vote_counts()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('DELETE', 'UPDATE') then
    update lists set
      upvotes = upvotes - (old.value = 1)::int,
      downvotes = downvotes - (old.value = -1)::int
    where id = old.list_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    update lists set
      upvotes = upvotes + (new.value = 1)::int,
      downvotes = downvotes + (new.value = -1)::int
    where id = new.list_id;
  end if;
  return null;
end $$;
create trigger list_votes_counts after insert or update or delete on public.list_votes
  for each row execute function public.tg_list_vote_counts();

create or replace function public.tg_entry_vote_counts()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('DELETE', 'UPDATE') then
    update list_entries set
      upvotes = upvotes - (old.value = 1)::int,
      downvotes = downvotes - (old.value = -1)::int
    where id = old.entry_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    update list_entries set
      upvotes = upvotes + (new.value = 1)::int,
      downvotes = downvotes + (new.value = -1)::int
    where id = new.entry_id;
  end if;
  return null;
end $$;
create trigger entry_votes_counts after insert or update or delete on public.entry_votes
  for each row execute function public.tg_entry_vote_counts();

create or replace function public.tg_entry_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update lists set entry_count = entry_count + 1, updated_at = now() where id = new.list_id;
  elsif tg_op = 'DELETE' then
    update lists set entry_count = entry_count - 1, updated_at = now() where id = old.list_id;
  end if;
  return null;
end $$;
create trigger list_entries_count after insert or delete on public.list_entries
  for each row execute function public.tg_entry_count();

create or replace function public.tg_comment_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update lists set comment_count = comment_count + 1 where id = new.list_id;
  else
    update lists set comment_count = comment_count - 1 where id = old.list_id;
  end if;
  return null;
end $$;
create trigger comments_count after insert or delete on public.comments
  for each row execute function public.tg_comment_count();

create or replace function public.tg_save_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update lists set save_count = save_count + 1 where id = new.list_id;
  else
    update lists set save_count = save_count - 1 where id = old.list_id;
  end if;
  return null;
end $$;
create trigger saves_count after insert or delete on public.saves
  for each row execute function public.tg_save_count();

-- Keep updated_at / published_at honest, and stop owners from editing the
-- counters or anchor flag through the API.
create or replace function public.tg_lists_guard()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.upvotes := 0; new.downvotes := 0; new.entry_count := 0;
      new.comment_count := 0; new.save_count := 0; new.is_anchor := false;
    else
      new.upvotes := old.upvotes; new.downvotes := old.downvotes;
      new.entry_count := old.entry_count; new.comment_count := old.comment_count;
      new.save_count := old.save_count; new.is_anchor := old.is_anchor;
      new.owner_id := old.owner_id;
    end if;
  end if;
  if new.is_public and new.published_at is null then new.published_at := now(); end if;
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  return new;
end $$;
create trigger lists_guard before insert or update on public.lists
  for each row execute function public.tg_lists_guard();

create or replace function public.tg_entries_guard()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.upvotes := 0; new.downvotes := 0;
    else
      new.upvotes := old.upvotes; new.downvotes := old.downvotes;
      new.list_id := old.list_id; new.place_id := old.place_id;
    end if;
  end if;
  return new;
end $$;
create trigger entries_guard before insert or update on public.list_entries
  for each row execute function public.tg_entries_guard();

-- Simple rate limits against spam and list stuffing.
create or replace function public.tg_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  recent int;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_table_name = 'comments' then
    select count(*) into recent from comments
      where author_id = new.author_id and created_at > now() - interval '1 minute';
    if recent >= 5 then raise exception 'Slow down: too many comments in a minute' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'lists' then
    select count(*) into recent from lists
      where owner_id = new.owner_id and created_at > now() - interval '1 day';
    if recent >= 30 then raise exception 'Daily list limit reached' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
create trigger comments_rate_limit before insert on public.comments
  for each row execute function public.tg_rate_limit();
create trigger lists_rate_limit before insert on public.lists
  for each row execute function public.tg_rate_limit();

-- ---------------------------------------------------------------------------
-- Views and functions used by the app
-- ---------------------------------------------------------------------------

-- Maker stats: lists, total upvotes, survival rate (share of their entries in
-- public lists that the community has not flagged off).
create or replace view public.profile_stats
with (security_invoker = true) as
select
  p.id as profile_id,
  (select count(*) from lists l where l.owner_id = p.id and l.is_public)::int as list_count,
  coalesce((select sum(l.upvotes) from lists l where l.owner_id = p.id and l.is_public), 0)::int as total_upvotes,
  (select count(*) from follows f where f.followee_id = p.id)::int as follower_count,
  (select count(*) from follows f where f.follower_id = p.id)::int as following_count,
  (select count(*) from list_entries e join lists l on l.id = e.list_id
     where l.owner_id = p.id and l.is_public)::int as entry_count,
  (select count(*) from list_entries e join lists l on l.id = e.list_id
     where l.owner_id = p.id and l.is_public and not e.is_flagged)::int as surviving_count
from profiles p;

create or replace function public.city_stats(p_city uuid)
returns table (list_count int, place_count int, maker_count int)
language sql stable security invoker set search_path = public as $$
  select
    (select count(*) from lists where city_id = p_city and is_public)::int,
    (select count(distinct e.place_id) from list_entries e join lists l on l.id = e.list_id
       where l.city_id = p_city and l.is_public)::int,
    (select count(distinct owner_id) from lists where city_id = p_city and is_public)::int;
$$;

-- Top makers in a city by upvotes on their public lists there.
create or replace function public.city_top_makers(p_city uuid, p_limit int default 8)
returns table (profile_id uuid, username text, display_name text, avatar_url text,
               list_count int, upvotes int)
language sql stable security invoker set search_path = public as $$
  select p.id, p.username::text, p.display_name, p.avatar_url,
         count(l.id)::int, coalesce(sum(l.upvotes), 0)::int
  from lists l join profiles p on p.id = l.owner_id
  where l.city_id = p_city and l.is_public
  group by p.id
  order by 6 desc, 5 desc
  limit p_limit;
$$;

-- Hot ranking for feeds: score decays with age (HN-style gravity).
create or replace function public.hot_rank(p_score int, p_published timestamptz)
returns double precision language sql stable as $$
  select (greatest(p_score, 0) + 1)::double precision
         / power(extract(epoch from (now() - coalesce(p_published, now()))) / 3600 + 2, 1.5);
$$;

-- Copy a public list (or your own) into a new private draft owned by the
-- caller, keeping entries, order and notes.
create or replace function public.copy_list(p_list uuid, p_slug text)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  src lists;
  new_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to copy a list'; end if;
  select * into src from lists where id = p_list;
  if not found then raise exception 'List not found'; end if;

  insert into lists (slug, owner_id, city_id, title, description, tags, is_public, copied_from)
  values (p_slug, auth.uid(), src.city_id, left('My version of ' || src.title, 120),
          src.description, src.tags, false, src.id)
  returning id into new_id;

  insert into list_entries (list_id, place_id, position, note)
  select new_id, place_id, position, note from list_entries where list_id = src.id;

  return new_id;
end $$;

-- Lat/lng helpers for the client (PostgREST returns geography as hex WKB).
create or replace view public.places_view
with (security_invoker = true) as
select id, source, google_place_id, city_id, name, address, neighborhood, primary_type,
       price_level, maps_uri, fetched_at,
       extensions.st_y(location::extensions.geometry) as lat,
       extensions.st_x(location::extensions.geometry) as lng
from places;

create or replace view public.cities_view
with (security_invoker = true) as
select id, slug, name, region, country, tagline, radius_m, is_launched,
       extensions.st_y(center::extensions.geometry) as lat,
       extensions.st_x(center::extensions.geometry) as lng
from cities;

-- Fuzzy place search (used when no Google key is configured, and for import
-- matching against places we already know).
create or replace function public.search_places(p_query text, p_city uuid default null, p_limit int default 8)
returns setof public.places_view
language sql stable security invoker set search_path = public, extensions as $$
  select v.* from places_view v
  where (p_city is null or v.city_id = p_city)
    and (v.name ilike '%' || p_query || '%' or extensions.similarity(v.name, p_query) > 0.3)
  order by extensions.similarity(v.name, p_query) desc
  limit p_limit;
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.cities       enable row level security;
alter table public.profiles     enable row level security;
alter table public.places       enable row level security;
alter table public.lists        enable row level security;
alter table public.list_entries enable row level security;
alter table public.list_votes   enable row level security;
alter table public.entry_votes  enable row level security;
alter table public.follows      enable row level security;
alter table public.saves        enable row level security;
alter table public.comments     enable row level security;

create or replace function public.can_read_list(p_list uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from lists where id = p_list and (is_public or owner_id = auth.uid()));
$$;
create or replace function public.owns_list(p_list uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from lists where id = p_list and owner_id = auth.uid());
$$;

-- cities, places: world-readable; writes only by the service role (server).
create policy cities_read on public.cities for select using (true);
create policy places_read on public.places for select using (true);

-- profiles
create policy profiles_read on public.profiles for select using (true);
create policy profiles_update on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- lists
create policy lists_read on public.lists for select
  using (is_public or owner_id = auth.uid());
create policy lists_insert on public.lists for insert to authenticated
  with check (owner_id = auth.uid());
create policy lists_update on public.lists for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy lists_delete on public.lists for delete to authenticated
  using (owner_id = auth.uid());

-- entries
create policy entries_read on public.list_entries for select
  using (public.can_read_list(list_id));
create policy entries_insert on public.list_entries for insert to authenticated
  with check (public.owns_list(list_id));
create policy entries_update on public.list_entries for update to authenticated
  using (public.owns_list(list_id)) with check (public.owns_list(list_id));
create policy entries_delete on public.list_entries for delete to authenticated
  using (public.owns_list(list_id));

-- votes: you see and change only your own; only on lists you can read.
create policy list_votes_own on public.list_votes for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_read_list(list_id));
create policy entry_votes_own on public.entry_votes for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and public.can_read_list((select list_id from public.list_entries where id = entry_id))
  );

-- follows: public graph, you manage your own edges.
create policy follows_read on public.follows for select using (true);
create policy follows_insert on public.follows for insert to authenticated
  with check (follower_id = auth.uid());
create policy follows_delete on public.follows for delete to authenticated
  using (follower_id = auth.uid());

-- saves: private to the saver.
create policy saves_own on public.saves for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_read_list(list_id));

-- comments
create policy comments_read on public.comments for select
  using (public.can_read_list(list_id));
create policy comments_insert on public.comments for insert to authenticated
  with check (author_id = auth.uid() and public.can_read_list(list_id));
create policy comments_delete on public.comments for delete to authenticated
  using (author_id = auth.uid() or public.owns_list(list_id));

grant usage on schema public to anon, authenticated;
grant select on public.profile_stats, public.places_view, public.cities_view to anon, authenticated;
grant execute on function public.city_stats(uuid), public.city_top_makers(uuid, int),
  public.hot_rank(int, timestamptz), public.search_places(text, uuid, int) to anon, authenticated;
grant execute on function public.copy_list(uuid, text) to authenticated;
revoke execute on function public.copy_list(uuid, text) from anon;

-- ---------------------------------------------------------------------------
-- Launch cities
-- ---------------------------------------------------------------------------
insert into public.cities (slug, name, region, country, tagline, center, radius_m, is_launched) values
  ('los-angeles', 'Los Angeles', 'California', 'USA',
   'The best of LA, from the people who actually eat, sleep and wander here. Ranked by the community, not by ads.',
   extensions.st_setsrid(extensions.st_makepoint(-118.2437, 34.0522), 4326)::extensions.geography, 60000, true),
  ('new-york', 'New York', 'New York', 'USA',
   'New York, by the people who know which line is worth it.',
   extensions.st_setsrid(extensions.st_makepoint(-73.9857, 40.7484), 4326)::extensions.geography, 40000, false);
