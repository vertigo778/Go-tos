-- Where an imported list came from. We keep only the link and site name for
-- credit; the source's own write-ups and photos are never copied.
alter table public.lists
  add column source_url text check (source_url is null or (source_url ~ '^https?://' and length(source_url) <= 2000)),
  add column source_name text check (source_name is null or length(source_name) <= 200);
