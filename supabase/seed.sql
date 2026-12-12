-- Local dev: one live day for today (Europe/Istanbul). Synthetic data only.
-- Photo files don't exist locally; broken images in local dev are expected.
insert into cars (status, play_date, position, title, city, district, listed_on, specs, description, photos, price)
select 'approved', (now() at time zone 'Europe/Istanbul')::date, s.n,
  s.title, s.city, s.district, (now() at time zone 'Europe/Istanbul')::date - 3,
  jsonb_build_object(
    'make', 'Örnek Marka', 'series', 'Model', 'model', substring(s.title from 19), 'condition', 'İkinci El',
    'engineSize', '1598 cc', 'warranty', 'Hayır', 'heavyDamage', s.n = 2, 'plateOrigin', 'Türkiye (TR) Plakalı',
    'year', s.year, 'km', s.km, 'fuel', 'Benzin', 'gearbox', 'Otomatik',
    'color', 'Beyaz', 'bodyType', 'Sedan', 'enginePower', '110 HP',
    'drivetrain', 'Önden Çekiş', 'paintedParts', '[]'::jsonb, 'changedParts', '[]'::jsonb,
    'damageRecordTL', null, 'sellerType', 'Sahibinden'),
  'Örnek ilan açıklaması ' || s.n || '. Bakımlı, temiz araç.',
  jsonb_build_array(jsonb_build_object('path', 'seed/car' || s.n || '-1.webp', 'width', 1280, 'height', 960)),
  s.price
from (values
  (1, 'Örnek Marka Model 1.4 Konfor', 'İstanbul', 'Kadıköy', 2016, 120000, 850000),
  (2, 'Örnek Marka Model 1.6 Dizel',  'Ankara',   'Çankaya', 2018, 90000, 1250000),
  (3, 'Örnek Marka Model 1.0 Turbo',  'İzmir',    'Bornova', 2020, 45000, 1650000),
  (4, 'Örnek Marka Model 2.0 Premium','Bursa',    'Nilüfer', 2014, 210000, 620000),
  (5, 'Örnek Marka Model Hibrit',     'Antalya',  'Muratpaşa', 2022, 30000, 2100000)
) as s(n, title, city, district, year, km, price);

-- Zor (photo-only) set for today: same fake photos, made-up prices.
insert into cars (status, mode, play_date, position, title, city, district, listed_on, specs, description, photos, price)
select 'approved', 'zor', (now() at time zone 'Europe/Istanbul')::date, s.n,
  'Zor Araç ' || s.n, 'İstanbul', 'Kadıköy', (now() at time zone 'Europe/Istanbul')::date - 3,
  jsonb_build_object(
    'make', 'Örnek Marka', 'series', 'Model', 'model', 'Zor ' || s.n, 'condition', 'İkinci El',
    'engineSize', '1598 cc', 'warranty', 'Hayır', 'heavyDamage', false, 'plateOrigin', 'Türkiye (TR) Plakalı',
    'year', s.year, 'km', s.km, 'fuel', 'Benzin', 'gearbox', 'Otomatik',
    'color', 'Beyaz', 'bodyType', 'Sedan', 'enginePower', '110 HP',
    'drivetrain', 'Önden Çekiş', 'paintedParts', '[]'::jsonb, 'changedParts', '[]'::jsonb,
    'damageRecordTL', null, 'sellerType', 'Sahibinden'),
  'Örnek zor ilan ' || s.n || '.',
  jsonb_build_array(jsonb_build_object('path', 'seed/car' || s.n || '-1.webp', 'width', 1280, 'height', 960)),
  s.price
from (values
  (1, 2016, 120000, 850000),
  (2, 2018, 90000, 1250000),
  (3, 2020, 45000, 1650000),
  (4, 2014, 210000, 620000),
  (5, 2022, 30000, 2100000)
) as s(n, year, km, price);

-- Yesterday's regular set, for the archive (synthetic; same fake photos).
insert into cars (status, play_date, position, title, city, district, listed_on, specs, description, photos, price)
select 'approved', (now() at time zone 'Europe/Istanbul')::date - 1, s.n,
  'Dünkü Araç ' || s.n, 'İstanbul', 'Kadıköy', (now() at time zone 'Europe/Istanbul')::date - 4,
  jsonb_build_object(
    'make', 'Örnek Marka', 'series', 'Model', 'model', 'Dünkü ' || s.n, 'condition', 'İkinci El',
    'engineSize', '1598 cc', 'warranty', 'Hayır', 'heavyDamage', false, 'plateOrigin', 'Türkiye (TR) Plakalı',
    'year', s.year, 'km', s.km, 'fuel', 'Benzin', 'gearbox', 'Otomatik',
    'color', 'Beyaz', 'bodyType', 'Sedan', 'enginePower', '110 HP',
    'drivetrain', 'Önden Çekiş', 'paintedParts', '[]'::jsonb, 'changedParts', '[]'::jsonb,
    'damageRecordTL', null, 'sellerType', 'Sahibinden'),
  'Örnek dünkü ilan ' || s.n || '.',
  jsonb_build_array(jsonb_build_object('path', 'seed/car' || s.n || '-1.webp', 'width', 1280, 'height', 960)),
  s.price
from (values
  (1, 2016, 120000, 850000),
  (2, 2018, 90000, 1250000),
  (3, 2020, 45000, 1650000),
  (4, 2014, 210000, 620000),
  (5, 2022, 30000, 2100000)
) as s(n, year, km, price);

-- Two made-up players who played yesterday on the day, so an archive player gets a rank.
insert into guesses (player_id, car_id, guess, multiplier)
select p.player_id, c.id, round(c.price * p.factor)::bigint, greatest(p.factor, 1 / p.factor)
from cars c
cross join (values
  ('00000000-0000-4000-8000-0000000000a1'::uuid, 1.10::double precision),
  ('00000000-0000-4000-8000-0000000000a2'::uuid, 1.60::double precision)
) as p(player_id, factor)
where c.play_date = (now() at time zone 'Europe/Istanbul')::date - 1 and c.mode = 'regular';
