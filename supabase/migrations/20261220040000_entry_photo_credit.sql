-- Optional credit for photos that need attribution (e.g. Wikimedia Commons CC BY / BY-SA).
alter table public.entry_photos
  add column if not exists credit_text text,
  add column if not exists credit_url  text,
  add column if not exists license     text,
  add column if not exists license_url text;
