-- Owners can add their own photo to any place on their list. It is shown
-- instead of the Google photo on that list. Files live in the public
-- entry-photos bucket; uploads go through the server (service role).
alter table public.list_entries add column if not exists photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('entry-photos', 'entry-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
