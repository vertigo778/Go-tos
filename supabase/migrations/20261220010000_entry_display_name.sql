-- Owners can give a place on their list their own name (shown instead of the place's name).
alter table public.list_entries add column if not exists display_name text
  check (display_name is null or char_length(display_name) between 1 and 120);
