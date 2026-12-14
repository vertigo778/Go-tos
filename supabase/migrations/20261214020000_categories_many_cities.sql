-- List categories, and a "Many cities" pseudo-city for lists that cross city lines.

alter table public.lists
  add column category text not null default 'mixed'
    check (category in ('food', 'lodging', 'things_to_do', 'nightlife', 'shopping', 'mixed'));
-- Every list so far is a food list.
update public.lists set category = 'food';
create index lists_city_category_idx on public.lists (city_id, category, score desc) where is_public;

alter table public.cities add column is_multi boolean not null default false;
insert into public.cities (slug, name, region, country, tagline, center, radius_m, is_launched, is_multi) values
  ('many', 'Many cities', null, 'Worldwide',
   'Lists that cross city lines: road trips, coast-to-coast favorites and picks from all over.',
   extensions.st_setsrid(extensions.st_makepoint(0, 0), 4326)::extensions.geography, 50000, true, true)
on conflict (slug) do nothing;

create or replace view public.cities_view
with (security_invoker = true) as
select id, slug, name, region, country, tagline, radius_m, is_launched,
       extensions.st_y(center::extensions.geometry) as lat,
       extensions.st_x(center::extensions.geometry) as lng,
       is_multi
from cities;
