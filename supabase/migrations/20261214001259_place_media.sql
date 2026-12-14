-- Stored place photos (Supabase Storage) and Google rating, so each place is
-- fetched from Google once instead of on every view. Ratings are refreshed
-- after 30 days; photos are kept until the place is deleted.
create table public.place_media (
  place_id          uuid primary key references public.places(id) on delete cascade,
  photo_path        text,          -- object in the place-photos bucket, null if Google has no photo
  photo_author      text,
  photo_author_uri  text,
  rating            numeric(2,1),
  rating_count      integer,
  photo_fetched_at  timestamptz,
  rating_fetched_at timestamptz
);

alter table public.place_media enable row level security;
create policy place_media_read on public.place_media for select using (true);
grant select on public.place_media to anon, authenticated;
-- Writes come only from the server with the service role.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('place-photos', 'place-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
