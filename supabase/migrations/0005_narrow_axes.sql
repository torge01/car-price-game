-- Aggregates computed in the database so that reveals and day results stay correct and small
-- however many players there are (the API caps responses at max_rows = 1000 rows).
-- Both functions return one small fixed-size row; no per-player rows leave the database.
-- Bin formulas must match src/lib/histogram.ts exactly:
--   guess position  p = (clamp(log10(g/a) / log10(3), -1, 1) + 1) / 2   (40 bins, axis ÷3 .. ×3)
--   score position  p = clamp(ln(s) / ln(3), 0, 1)           (30 bins, axis ×1 .. ×3)
--   bin index       min(n - 1, floor(p * n))

-- One car, one player. No row when the player has no stored guess for the car.
-- others / others_worse: other players' guesses, and how many of them have a larger multiplier.
-- guesses: raw guess values, only when fewer than 20 guesses exist (the UI shows dots then).
create or replace function car_guess_stats(p_car uuid, p_player uuid)
returns table (
  price bigint, guess bigint, multiplier double precision, total int, bins int[],
  others int, others_worse int, guesses bigint[]
)
language sql stable as $$
  with car as (select c.price from cars c where c.id = p_car),
  me as (select g.guess, g.multiplier from guesses g where g.car_id = p_car and g.player_id = p_player),
  pos as (
    select g.player_id, g.guess, g.multiplier,
      least(39, floor(
        (greatest(-1::float8, least(1::float8, log10(g.guess::float8 / car.price::float8) / log10(3::float8))) + 1) / 2 * 40
      ))::int as bin
    from guesses g cross join car
    where g.car_id = p_car
  ),
  agg as (
    select count(*)::int as total,
      (count(*) filter (where pos.player_id <> p_player))::int as others,
      (count(*) filter (where pos.player_id <> p_player and pos.multiplier > (select me.multiplier from me)))::int
        as others_worse
    from pos
  ),
  binned as (
    select array_agg(coalesce(c.n, 0) order by b.i) as bins
    from generate_series(0, 39) as b(i)
    left join (select pos.bin, count(*)::int as n from pos group by pos.bin) c on c.bin = b.i
  )
  select car.price, me.guess, me.multiplier, agg.total, binned.bins, agg.others, agg.others_worse,
    case when agg.total < 20 then (select array_agg(pos.guess order by pos.guess) from pos) end
  from car, me, agg, binned
$$;

-- One day, one player; always exactly one row. Uses day_scores (approved cars only, pulled excluded).
-- score: null when the player hasn't finished. players: finished players incl. me.
-- worse: other finished players with a strictly larger score.
create or replace function day_score_stats(d date, p_player uuid)
returns table (score double precision, players int, worse int, bins int[])
language sql stable as $$
  with s as (
    select ds.player_id, ds.score,
      least(29, floor(greatest(0::float8, least(1::float8, ln(ds.score) / ln(3::float8))) * 30))::int as bin
    from day_scores(d) ds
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
revoke execute on function car_guess_stats(uuid, uuid) from public, anon, authenticated;
revoke execute on function day_score_stats(date, uuid) from public, anon, authenticated;
