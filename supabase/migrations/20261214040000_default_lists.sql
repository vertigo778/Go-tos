-- Every member gets two built-in lists, like Google Maps: Favorites and
-- Want to Go. They start private, can be renamed or published, but not deleted.

alter table public.lists add column kind text check (kind in ('favorites', 'want_to_go'));
create unique index lists_owner_kind_idx on public.lists (owner_id, kind) where kind is not null;

-- Members can't set or change kind themselves.
create or replace function public.tg_lists_kind_guard()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then new.kind := null; else new.kind := old.kind; end if;
  end if;
  return new;
end $$;
create trigger lists_kind_guard before insert or update on public.lists
  for each row execute function public.tg_lists_kind_guard();

drop policy lists_delete on public.lists;
create policy lists_delete on public.lists for delete to authenticated
  using (owner_id = auth.uid() and kind is null);

create or replace function public.create_default_lists(p_owner uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  many uuid := (select id from cities where is_multi limit 1);
begin
  if many is null then return; end if;
  insert into lists (slug, owner_id, city_id, title, description, category, is_public, kind) values
    ('favorites-' || substr(md5(p_owner::text || 'fav'), 1, 8), p_owner, many, 'Favorites',
     'Places I love.', 'mixed', false, 'favorites'),
    ('want-to-go-' || substr(md5(p_owner::text || 'wtg'), 1, 8), p_owner, many, 'Want to Go',
     'Places on my list to try.', 'mixed', false, 'want_to_go')
  on conflict do nothing;
end $$;
revoke execute on function public.create_default_lists(uuid) from public, anon, authenticated;

create or replace function public.tg_profile_default_lists()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.create_default_lists(new.id);
  return null;
end $$;
create trigger profiles_default_lists after insert on public.profiles
  for each row execute function public.tg_profile_default_lists();

-- Backfill everyone who already has a profile.
select public.create_default_lists(id) from public.profiles;

-- "Public" chosen when making a list: it goes live once it has 3 places.
alter table public.lists add column publish_when_ready boolean not null default false;
