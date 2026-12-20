-- Word-based list search: every word must appear somewhere in the list
-- (title, description, tags, category, city, or a place on it), in any order.
create or replace function public.search_lists(p_words text[], p_city uuid default null, p_limit int default 30)
returns table (id uuid, rank real)
language sql stable security invoker set search_path = public, extensions as $$
  with docs as (
    select l.id, l.score,
      lower(l.title) as title,
      lower(concat_ws(' ', l.title, l.description, array_to_string(l.tags, ' '),
        replace(l.category, '_', ' '),
        case l.category when 'food' then 'food drink restaurants eats dining'
                        when 'lodging' then 'hotels stays lodging'
                        when 'things_to_do' then 'things to do sights activities'
                        when 'nightlife' then 'bars nightlife drinks cocktails'
                        when 'shopping' then 'shops shopping stores' else '' end,
        c.name)) as doc,
      (select lower(string_agg(concat_ws(' ', p.name, p.neighborhood, p.primary_type), ' '))
         from list_entries e join places p on p.id = e.place_id
        where e.list_id = l.id) as places_doc
    from lists l join cities c on c.id = l.city_id
    where l.is_public and (p_city is null or l.city_id = p_city)
  )
  select d.id,
    (select count(*) from unnest(p_words) w where d.title like '%' || w || '%')::real * 10
      + least(greatest(d.score, 0), 1000)::real / 1000 as rank
  from docs d
  where not exists (
    select 1 from unnest(p_words) w
    where not (d.doc like '%' || w || '%'
               or coalesce(d.places_doc, '') like '%' || w || '%'
               or extensions.word_similarity(w, d.doc) > 0.7)
  )
  order by rank desc, d.score desc
  limit p_limit;
$$;
grant execute on function public.search_lists(text[], uuid, int) to anon, authenticated;
