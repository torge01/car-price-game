-- Every car belongs to one set: the regular daily game or the photo-only "zor" game (hard mode).
-- Existing cars become regular. Each set has its own slots 1..5 per day, and its own scores.
-- Calls without a mode (day_scores(d), day_score_stats(d, p_player)) mean regular and return exactly what they did
-- before, so the code that is live when this is pushed keeps working.
-- DEPLOY ORDER: push this BEFORE the code that reads `mode`. No zor car may be approved until that code is live
-- (older code reads a day's cars by date only).

alter table cars add column mode text not null default 'regular' check (mode in ('regular', 'zor'));

-- Same rule as 0006 (a pulled car does not hold its slot), now per set.
drop index if exists cars_slot;
create unique index cars_slot on cars (play_date, mode, position) where play_date is not null and status <> 'pulled';

-- The Supabase CLI applies this file in one transaction, so live calls never see the functions missing.
-- Drop and recreate rather than overload: an overload next to a defaulted argument makes day_scores(d) ambiguous.
drop function day_score_stats(date, uuid);
drop function day_scores(date);

-- Migration 0007's day_scores, limited to one set.
create function day_scores(d date, p_mode text default 'regular') returns table (player_id uuid, score double precision)
language sql stable as $$
  with slots as (
    select distinct c.position from cars c where c.play_date = d and c.mode = p_mode and c.status = 'approved'
  ),
  slot_cars as (
    select c.id, c.position, c.status from cars c
    where c.play_date = d and c.mode = p_mode and c.status in ('approved', 'pulled')
      and c.position in (select s.position from slots s)
  ),
  per_slot as (
    select distinct on (g.player_id, sc.position) g.player_id, sc.position, g.multiplier
    from guesses g join slot_cars sc on sc.id = g.car_id
    order by g.player_id, sc.position, (sc.status = 'approved') desc, g.created_at
  )
  select p.player_id, exp(avg(ln(p.multiplier)))
  from per_slot p
  group by p.player_id
  having count(*) = (select count(*) from slots)
$$;

-- Migration 0005's day_score_stats (30 bins, axis ×1 .. ×3), for one set.
create function day_score_stats(d date, p_player uuid, p_mode text default 'regular')
returns table (score double precision, players int, worse int, bins int[])
language sql stable as $$
  with s as (
    select ds.player_id, ds.score,
      least(29, floor(greatest(0::float8, least(1::float8, ln(ds.score) / ln(3::float8))) * 30))::int as bin
    from day_scores(d, p_mode) ds
  ),
  me as (select s.score from s where s.player_id = p_player)
  select
    (select me.score from me),
    (select count(*)::int from s),
    (select count(*)::int from s where s.player_id <> p_player and s.score > (select me.score from me)),
    (select array_agg(coalesce(c.n, 0) order by b.i)
       from generate_series(0, 29) as b(i)
       left join (select s.bin, count(*)::int as n from s group by s.bin) c on c.bin = b.i)
$$;

-- Server (service role) only; anon/authenticated would see nothing through RLS anyway.
revoke execute on function day_scores(date, text) from public, anon, authenticated;
revoke execute on function day_score_stats(date, uuid, text) from public, anon, authenticated;
-- Explicit, so the server keeps access even if the project's default privileges ever change (drop+create drops old grants).
grant execute on function day_scores(date, text), day_score_stats(date, uuid, text) to service_role;
