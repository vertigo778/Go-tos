-- Local development seed only (`supabase db reset`). Demo makers and lists so
-- every page has something on it. Not for production: real LA seeding is
-- step 4 of the plan.
set search_path = public, extensions;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'maya@example.com',  '{"full_name":"Maya Okafor"}'),
  ('00000000-0000-0000-0000-00000000000b', 'jorge@example.com', '{"full_name":"Jorge R."}'),
  ('00000000-0000-0000-0000-00000000000c', 'aiko@example.com',  '{"full_name":"Aiko K."}'),
  ('00000000-0000-0000-0000-00000000000d', 'sam@example.com',   '{"full_name":"Sam Patel"}');

update profiles set username = 'maya',  bio = 'Twelve years of eating across LA. Trucks over tablecloths.' where id = '00000000-0000-0000-0000-00000000000a';
update profiles set username = 'jorge', bio = 'Eastside. Coffee, then tacos, then more coffee.' where id = '00000000-0000-0000-0000-00000000000b';
update profiles set username = 'aiko' where id = '00000000-0000-0000-0000-00000000000c';
update profiles set username = 'sam', bio = 'Hikes and hotel bars.' where id = '00000000-0000-0000-0000-00000000000d';
update profiles set home_city_id = (select id from cities where slug = 'los-angeles');

-- Demo places ("manual" source, approximate coordinates).
with la as (select id from cities where slug = 'los-angeles')
insert into places (id, source, city_id, name, address, neighborhood, primary_type, price_level, location)
select v.id::uuid, 'manual', la.id, v.name, v.addr, v.hood, v.kind, v.price,
       st_setsrid(st_makepoint(v.lng, v.lat), 4326)::geography
from la, (values
  ('10000000-0000-0000-0000-000000000001', 'Leo''s Tacos Truck', '1515 S La Brea Ave', 'Mid-City', 'Taco truck', 1, 34.0469, -118.3442),
  ('10000000-0000-0000-0000-000000000002', 'Sonoratown', '208 E 8th St', 'Downtown', 'Taqueria', 1, 34.0418, -118.2531),
  ('10000000-0000-0000-0000-000000000003', 'Mariscos Jalisco', '3040 E Olympic Blvd', 'Boyle Heights', 'Taco truck', 1, 34.0191, -118.2104),
  ('10000000-0000-0000-0000-000000000004', 'Guisados', '1261 W Sunset Blvd', 'Echo Park', 'Taqueria', 1, 34.0705, -118.2509),
  ('10000000-0000-0000-0000-000000000005', 'Teddy''s Red Tacos', '46 Windward Ave', 'Venice', 'Taqueria', 2, 33.9877, -118.4712),
  ('10000000-0000-0000-0000-000000000006', 'Holbox', '3655 S Grand Ave', 'Exposition Park', 'Seafood', 2, 34.0161, -118.2786),
  ('10000000-0000-0000-0000-000000000007', 'Tire Shop Taqueria', '4504 S Central Ave', 'South LA', 'Taco stand', 1, 34.0016, -118.2563),
  ('10000000-0000-0000-0000-000000000008', 'Tacos 1986', '1043 N Highland Ave', 'Hollywood', 'Taqueria', 1, 34.0903, -118.3385),
  ('10000000-0000-0000-0000-000000000009', 'Go Get Em Tiger', '230 N Larchmont Blvd', 'Larchmont', 'Coffee shop', 2, 34.0759, -118.3236),
  ('10000000-0000-0000-0000-00000000000a', 'Maru Coffee', '1936 Hillhurst Ave', 'Los Feliz', 'Coffee shop', 2, 34.1067, -118.2873),
  ('10000000-0000-0000-0000-00000000000b', 'Verve Coffee Roasters', '833 S Spring St', 'Downtown', 'Coffee shop', 2, 34.0425, -118.2544),
  ('10000000-0000-0000-0000-00000000000c', 'Griffith Observatory', '2800 E Observatory Rd', 'Griffith Park', 'Landmark', null, 34.1184, -118.3004),
  ('10000000-0000-0000-0000-00000000000d', 'The Getty', '1200 Getty Center Dr', 'Brentwood', 'Museum', null,34.0780, -118.4741),
  ('10000000-0000-0000-0000-00000000000e', 'Grand Central Market', '317 S Broadway', 'Downtown', 'Food hall', 2, 34.0508, -118.2490)
) as v(id, name, addr, hood, kind, price, lat, lng);

insert into lists (id, slug, owner_id, city_id, title, description, tags, is_public) values
  ('20000000-0000-0000-0000-000000000001', 'my-la-taco-go-tos-mk3f',
   '00000000-0000-0000-0000-00000000000a', (select id from cities where slug = 'los-angeles'),
   'My LA taco go-tos, after 12 years of eating my way across the city',
   'No sit-down Mexican, no fusion. Trucks, stands and counters where the tortilla is the point. Ordered by how far I''d drive for it.',
   '{Tacos,"Street food","Under $20"}', true),
  ('20000000-0000-0000-0000-000000000002', 'coffee-shops-you-can-work-from-9x2a',
   '00000000-0000-0000-0000-00000000000b', (select id from cities where slug = 'los-angeles'),
   'Coffee shops you can actually work from',
   'Outlets, wifi, and nobody glaring at you after hour two.',
   '{Coffee,"Work-friendly"}', true),
  ('20000000-0000-0000-0000-000000000003', 'first-timer-la-essentials-a7c1',
   '00000000-0000-0000-0000-00000000000d', (select id from cities where slug = 'los-angeles'),
   'The places every first-timer in LA should know',
   'A short, opinionated starter kit.',
   '{"First time","Sights"}', true);
update lists set is_anchor = true where id = '20000000-0000-0000-0000-000000000003';

insert into list_entries (list_id, place_id, position, note) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'The trompo al pastor, shaved straight onto the tortilla with a slice of pineapple. Go after 9pm.'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 2, 'Flour tortillas made in front of you. The chivichanga is the order, no debate.'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 3, 'Fried shrimp tacos with that salsa and avocado. Eat it standing, right there.'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 4, 'Get the sampler of six stews. The chicharron is the sleeper.'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000005', 5, 'Birria with consomme for dipping. Messy, worth it.'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000006', 6, 'Seafood from the Yucatan. Smoked kanpachi taco is the best thing in the Mercado.'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000007', 7, 'Asada over wood fire in a tire shop lot. Weekend nights only.'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000008', 8, 'Tijuana-style adobada, always a line, moves fast.'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000009', 1, 'Big tables in back, and the Almond Butter Latte.'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a', 2, 'Quiet, beautiful, slow pour-over. Not for calls.'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000b', 3, 'Downtown, outlets along the wall.'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000c', 1, 'Go at sunset, stay for the city lights.'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000d', 2, 'Free, gardens alone are worth the tram ride.'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000e', 3, 'Eat your way through it. Eggslut is optional.'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 4, 'If you only have one taco, make it this one.');

insert into list_votes (user_id, list_id, value) values
  ('00000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-000000000001', 1),
  ('00000000-0000-0000-0000-00000000000c', '20000000-0000-0000-0000-000000000001', 1),
  ('00000000-0000-0000-0000-00000000000d', '20000000-0000-0000-0000-000000000001', 1),
  ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000002', 1),
  ('00000000-0000-0000-0000-00000000000c', '20000000-0000-0000-0000-000000000003', 1);

insert into follows (follower_id, followee_id) values
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

insert into comments (list_id, author_id, body) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b',
   'Sonoratown at #2 is correct and I will not be taking questions. Would swap in Tacos 1986 for the Leo''s spot though.'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c',
   'Saved for my trip in March. Copied it and added the Eastside spots near my hotel.');

-- Categories for the sample lists.
update lists set category = 'food';
update lists set category = 'things_to_do' where id = '20000000-0000-0000-0000-000000000003';
