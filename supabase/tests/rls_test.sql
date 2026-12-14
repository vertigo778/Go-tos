-- Schema, trigger and RLS checks. Run after the migration and seed.sql:
--   npm run test:db
-- Each block raises on failure; the script stops at the first one.
\set ON_ERROR_STOP 1
set search_path = public, extensions;

-- Counters from the seed
do $$ declare l lists; begin
  select * into l from lists where id = '20000000-0000-0000-0000-000000000001';
  assert l.upvotes = 3 and l.score = 3, 'list vote counter';
  assert l.entry_count = 8, 'entry counter';
  assert l.comment_count = 2, 'comment counter';
  assert l.published_at is not null, 'published_at set';
end $$;

-- Profiles were created by the auth trigger
do $$ begin
  assert (select count(*) from profiles) = 4, 'profiles created';
end $$;

-- ---- Anonymous visitor -------------------------------------------------------
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert (select count(*) from lists) = 3, 'anon sees public lists';
  assert (select count(*) from list_entries) = 15, 'anon sees entries of public lists';
  assert (select count(*) from list_votes) = 0, 'anon sees no individual votes';
  assert (select count(*) from saves) = 0, 'anon sees no saves';
  assert (select list_count from city_stats((select id from cities where slug = 'los-angeles'))) = 3, 'city stats';
end $$;
do $$ begin
  begin
    insert into comments (list_id, author_id, body)
      values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'hi');
    raise exception 'anon could comment';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ---- Aiko (c) ------------------------------------------------------------------
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);

-- Vote on an entry, flip it, and check counters follow.
insert into entry_votes (user_id, entry_id, value)
  select auth.uid(), id, 1 from list_entries
  where list_id = '20000000-0000-0000-0000-000000000001' and position = 1;
update entry_votes set value = -1 where user_id = auth.uid();
do $$ begin
  assert (select upvotes || '/' || downvotes from list_entries
          where list_id = '20000000-0000-0000-0000-000000000001' and position = 1) = '0/1',
         'entry vote flip';
end $$;

-- Can't vote as someone else.
do $$ begin
  begin
    insert into list_votes (user_id, list_id, value)
      values ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000002', 1);
    raise exception 'voted as another user';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Can't edit someone else's list (silently no rows under RLS).
update lists set title = 'hijacked' where id = '20000000-0000-0000-0000-000000000001';
do $$ begin
  assert (select title from lists where id = '20000000-0000-0000-0000-000000000001') <> 'hijacked',
         'edited a list I do not own';
end $$;

-- Can't add entries to someone else's list.
do $$ begin
  begin
    insert into list_entries (list_id, place_id, position)
      values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000009', 9);
    raise exception 'added entry to a list I do not own';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Create own list; counters can't be forged.
insert into lists (slug, owner_id, city_id, title, upvotes, is_anchor)
  values ('aiko-draft-1111', auth.uid(), (select id from cities where slug = 'los-angeles'),
          'Aiko draft', 999, true);
do $$ begin
  assert (select upvotes from lists where slug = 'aiko-draft-1111') = 0, 'forged upvotes';
  assert not (select is_anchor from lists where slug = 'aiko-draft-1111'), 'forged anchor';
  assert (select published_at from lists where slug = 'aiko-draft-1111') is null, 'draft not published';
end $$;

-- Copy Maya's list into a private draft.
do $$ declare new_id uuid; begin
  new_id := copy_list('20000000-0000-0000-0000-000000000001', 'my-version-test-2222');
  assert (select entry_count from lists where id = new_id) = 8, 'copy keeps entries';
  assert (select owner_id from lists where id = new_id) = auth.uid(), 'copy owned by caller';
  assert not (select is_public from lists where id = new_id), 'copy starts private';
end $$;

-- Save and follow.
insert into saves (user_id, list_id) values (auth.uid(), '20000000-0000-0000-0000-000000000002');
insert into follows (follower_id, followee_id) values (auth.uid(), '00000000-0000-0000-0000-00000000000b');
insert into comments (list_id, author_id, body) values ('20000000-0000-0000-0000-000000000002', auth.uid(), 'Great list');

-- ---- Jorge (b) can't see Aiko's drafts or saves -------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  assert (select count(*) from lists where owner_id = '00000000-0000-0000-0000-00000000000c') = 0,
         'saw private drafts';
  assert (select count(*) from saves) = 0, 'saw other saves';
  assert (select save_count from lists where id = '20000000-0000-0000-0000-000000000002') = 1, 'save counter';
end $$;

-- Owner of a list can delete comments on it.
delete from comments where list_id = '20000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select comment_count from lists where id = '20000000-0000-0000-0000-000000000002') = 0,
         'list owner deletes comment';
end $$;

-- Community flagging: 5+ net downs and >60% down marks an entry as flagged.
reset role;
insert into auth.users (id, email)
  select ('30000000-0000-0000-0000-00000000000' || g)::uuid, 'v' || g || '@example.com'
  from generate_series(1, 6) g;
insert into entry_votes (user_id, entry_id, value)
  select ('30000000-0000-0000-0000-00000000000' || g)::uuid, e.id, -1
  from generate_series(1, 6) g,
       (select id from list_entries where list_id = '20000000-0000-0000-0000-000000000002' and position = 3) e;
do $$ begin
  assert (select is_flagged from list_entries
          where list_id = '20000000-0000-0000-0000-000000000002' and position = 3), 'entry flagged';
  assert (select surviving_count from profile_stats where profile_id = '00000000-0000-0000-0000-00000000000b') = 2,
         'survival count';
end $$;

select 'ALL DB TESTS PASSED' as result;
