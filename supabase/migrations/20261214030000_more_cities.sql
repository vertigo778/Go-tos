-- More cities, all open for lists. New York opens too.
insert into public.cities (slug, name, region, country, center, radius_m, is_launched) values
  ('chicago', 'Chicago', 'Illinois', 'USA', extensions.st_setsrid(extensions.st_makepoint(-87.6298, 41.8781), 4326)::extensions.geography, 35000, true),
  ('new-orleans', 'New Orleans', 'Louisiana', 'USA', extensions.st_setsrid(extensions.st_makepoint(-90.0715, 29.9511), 4326)::extensions.geography, 25000, true),
  ('boston', 'Boston', 'Massachusetts', 'USA', extensions.st_setsrid(extensions.st_makepoint(-71.0589, 42.3601), 4326)::extensions.geography, 25000, true),
  ('san-francisco', 'San Francisco', 'California', 'USA', extensions.st_setsrid(extensions.st_makepoint(-122.4194, 37.7749), 4326)::extensions.geography, 25000, true),
  ('seattle', 'Seattle', 'Washington', 'USA', extensions.st_setsrid(extensions.st_makepoint(-122.3321, 47.6062), 4326)::extensions.geography, 25000, true),
  ('portland', 'Portland', 'Oregon', 'USA', extensions.st_setsrid(extensions.st_makepoint(-122.6765, 45.5152), 4326)::extensions.geography, 25000, true),
  ('san-diego', 'San Diego', 'California', 'USA', extensions.st_setsrid(extensions.st_makepoint(-117.1611, 32.7157), 4326)::extensions.geography, 35000, true),
  ('las-vegas', 'Las Vegas', 'Nevada', 'USA', extensions.st_setsrid(extensions.st_makepoint(-115.1398, 36.1699), 4326)::extensions.geography, 30000, true),
  ('denver', 'Denver', 'Colorado', 'USA', extensions.st_setsrid(extensions.st_makepoint(-104.9903, 39.7392), 4326)::extensions.geography, 30000, true),
  ('austin', 'Austin', 'Texas', 'USA', extensions.st_setsrid(extensions.st_makepoint(-97.7431, 30.2672), 4326)::extensions.geography, 30000, true),
  ('houston', 'Houston', 'Texas', 'USA', extensions.st_setsrid(extensions.st_makepoint(-95.3698, 29.7604), 4326)::extensions.geography, 45000, true),
  ('nashville', 'Nashville', 'Tennessee', 'USA', extensions.st_setsrid(extensions.st_makepoint(-86.7816, 36.1627), 4326)::extensions.geography, 30000, true),
  ('atlanta', 'Atlanta', 'Georgia', 'USA', extensions.st_setsrid(extensions.st_makepoint(-84.388, 33.749), 4326)::extensions.geography, 35000, true),
  ('miami', 'Miami', 'Florida', 'USA', extensions.st_setsrid(extensions.st_makepoint(-80.1918, 25.7617), 4326)::extensions.geography, 35000, true),
  ('washington-dc', 'Washington, D.C.', 'District of Columbia', 'USA', extensions.st_setsrid(extensions.st_makepoint(-77.0369, 38.9072), 4326)::extensions.geography, 25000, true),
  ('philadelphia', 'Philadelphia', 'Pennsylvania', 'USA', extensions.st_setsrid(extensions.st_makepoint(-75.1652, 39.9526), 4326)::extensions.geography, 25000, true),
  ('honolulu', 'Honolulu', 'Hawaii', 'USA', extensions.st_setsrid(extensions.st_makepoint(-157.8583, 21.3069), 4326)::extensions.geography, 30000, true),
  ('london', 'London', 'England', 'UK', extensions.st_setsrid(extensions.st_makepoint(-0.1276, 51.5072), 4326)::extensions.geography, 35000, true),
  ('paris', 'Paris', 'Île-de-France', 'France', extensions.st_setsrid(extensions.st_makepoint(2.3522, 48.8566), 4326)::extensions.geography, 20000, true),
  ('tokyo', 'Tokyo', null, 'Japan', extensions.st_setsrid(extensions.st_makepoint(139.6917, 35.6895), 4326)::extensions.geography, 40000, true),
  ('mexico-city', 'Mexico City', null, 'Mexico', extensions.st_setsrid(extensions.st_makepoint(-99.1332, 19.4326), 4326)::extensions.geography, 35000, true)
on conflict (slug) do nothing;
update public.cities set is_launched = true where slug = 'new-york';
