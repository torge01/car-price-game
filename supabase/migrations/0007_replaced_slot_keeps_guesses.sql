-- A replaced car keeps its guesses for its slot.
-- Slots are the positions of a day that hold an approved car. A player's guess for a slot is their guess on that
-- approved car, or else on a car pulled from that same position (one that was replaced). A pulled car whose position
-- was not refilled still counts for nothing (the day is played with fewer cars, as before).
-- If a player has both, the approved car's guess counts.
create or replace function day_scores(d date) returns table (player_id uuid, score double precision)
language sql stable as $$
  with slots as (
    select distinct c.position from cars c where c.play_date = d and c.status = 'approved'
  ),
  slot_cars as (
    select c.id, c.position, c.status from cars c
    where c.play_date = d and c.status in ('approved', 'pulled') and c.position in (select s.position from slots s)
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
