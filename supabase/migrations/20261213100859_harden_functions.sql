-- Pin search_path on the remaining functions and keep trigger-only functions
-- out of the public RPC API. can_read_list/owns_list stay executable because
-- RLS policies call them as the requesting role.
alter function public.tg_lists_guard() set search_path = public;
alter function public.tg_entries_guard() set search_path = public;
alter function public.hot_rank(int, timestamptz) set search_path = public;

revoke execute on function
  public.handle_new_user(),
  public.tg_list_vote_counts(),
  public.tg_entry_vote_counts(),
  public.tg_entry_count(),
  public.tg_comment_count(),
  public.tg_save_count(),
  public.tg_rate_limit(),
  public.tg_lists_guard(),
  public.tg_entries_guard()
from public, anon, authenticated;
