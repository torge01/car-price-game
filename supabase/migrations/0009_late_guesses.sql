-- Past-days archive: late guesses live in their own table, and compare against the on-day guesses.
-- Nothing that computes on-day results (day_scores, day_score_stats, car_guess_stats) reads late_guesses.
-- DEPLOY ORDER: push this BEFORE the archive code. The code that is live now never touches the new table or functions.

create table late_guesses (
  player_id uuid not null, car_id uuid not null references cars(id) on delete cascade,
  guess bigint not null check (guess > 0), multiplier double precision not null check (multiplier >= 1),
  created_at timestamptz not null default now(), primary key (player_id, car_id)
);
create index late_guesses_car_id on late_guesses (car_id);
alter table late_guesses enable row level security;   -- no policies: service role only

-- Migration 0005's car_guess_stats (40 bins, axis ÷3 .. ×3), but "me" is the player's LATE guess.
-- The others are the car's on-day guesses by other players. No row when the player has no late guess for the car.
create function late_car_guess_stats(p_car uuid, p_player uuid)
returns table (
  price bigint, guess bigint, multiplier double precision, total int, bins int[],
  others int, others_worse int, guesses bigint[]
)
language sql stable as $$
  with car as (select c.price from cars c where c.id = p_car),
  me as (select l.guess, l.multiplier from late_guesses l where l.car_id = p_car and l.player_id = p_player),
  g as (
    select g.player_id, g.guess, g.multiplier from guesses g where g.car_id = p_car and g.player_id <> p_player
    union all
    select p_player, me.guess, me.multiplier from me
  ),
  pos as (
    select g.player_id, g.guess, g.multiplier,
      least(39, floor(
        (greatest(-1::float8, least(1::float8, log10(g.guess::float8 / car.price::float8) / log10(3::float8))) + 1) / 2 * 40
      ))::int as bin
    from g cross join car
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

-- One archived day and set, one player; always exactly one row.
-- score: the player's combined score (on-day + late guesses, one per slot, same slot rule as day_scores);
--   null while a slot is missing.
-- players: on-day finishers other than the player, plus 1 when score is not null.
-- worse: on-day finishers with a strictly larger score. bins: those same rows (the player included).
create function archive_day_score_stats(d date, p_player uuid, p_mode text default 'regular')
returns table (score double precision, players int, worse int, bins int[])
language sql stable as $$
  with slots as (
    select distinct c.position from cars c where c.play_date = d and c.mode = p_mode and c.status = 'approved'
  ),
  slot_cars as (
    select c.id, c.position, c.status from cars c
    where c.play_date = d and c.mode = p_mode and c.status in ('approved', 'pulled')
      and c.position in (select s.position from slots s)
  ),
  mine as (
    select g.car_id, g.multiplier, g.created_at from guesses g where g.player_id = p_player
    union all
    select l.car_id, l.multiplier, l.created_at from late_guesses l where l.player_id = p_player
  ),
  my_slots as (
    select distinct on (sc.position) sc.position, m.multiplier
    from mine m join slot_cars sc on sc.id = m.car_id
    order by sc.position, (sc.status = 'approved') desc, m.created_at
  ),
  my_score as (
    select exp(avg(ln(my_slots.multiplier))) as score from my_slots
    having count(*) = (select count(*) from slots)
  ),
  s0 as (
    select ds.player_id, ds.score from day_scores(d, p_mode) ds where ds.player_id <> p_player
    union all
    select p_player, my_score.score from my_score
  ),
  s as (
    select s0.player_id, s0.score,
      least(29, floor(greatest(0::float8, least(1::float8, ln(s0.score) / ln(3::float8))) * 30))::int as bin
    from s0
  ),
  me as (select my_score.score from my_score)
  select
    (select me.score from me),
    (select count(*)::int from s),
    (select count(*)::int from s where s.player_id <> p_player and s.score > (select me.score from me)),
    (select array_agg(coalesce(c.n, 0) order by b.i)
       from generate_series(0, 29) as b(i)
       left join (select s.bin, count(*)::int as n from s group by s.bin) c on c.bin = b.i)
$$;

-- Migration 0004's price lock, now also counting late guesses.
create or replace function cars_guard_price() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.price is distinct from old.price
     and (exists (select 1 from guesses where car_id = old.id)
          or exists (select 1 from late_guesses where car_id = old.id)) then
    raise exception 'price_locked' using errcode = 'P0001';
  end if;
  return new;
end
$$;

-- Server (service role) only; anon/authenticated would see nothing through RLS anyway.
revoke execute on function late_car_guess_stats(uuid, uuid) from public, anon, authenticated;
revoke execute on function archive_day_score_stats(date, uuid, text) from public, anon, authenticated;
grant execute on function late_car_guess_stats(uuid, uuid), archive_day_score_stats(date, uuid, text) to service_role;
