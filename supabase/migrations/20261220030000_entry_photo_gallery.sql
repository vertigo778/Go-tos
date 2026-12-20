-- Many photos per place on a list (a gallery). The first one is the cover.
-- Replaces list_entries.photo_path, which is copied over and then unused.
create table if not exists public.entry_photos (
  id         uuid primary key default gen_random_uuid(),
  entry_id   uuid not null references public.list_entries(id) on delete cascade,
  path       text not null,           -- object in the entry-photos bucket
  created_at timestamptz not null default now()
);
create index if not exists entry_photos_entry_idx on public.entry_photos (entry_id, created_at);

alter table public.entry_photos enable row level security;
-- Readable whenever the entry is (the subquery runs under list_entries' own RLS).
create policy entry_photos_read on public.entry_photos for select
  using (exists (select 1 from public.list_entries e where e.id = entry_id));
grant select on public.entry_photos to anon, authenticated;
-- Writes come only from the server with the service role, after an owner check.

insert into public.entry_photos (entry_id, path)
select id, photo_path from public.list_entries where photo_path is not null;
