-- The price of a car cannot change once any guess exists for it. Enforced inside the UPDATE
-- statement itself, so the check and the write are atomic with respect to the owner's other edits.
create function cars_guard_price() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.price is distinct from old.price
     and exists (select 1 from guesses where car_id = old.id) then
    raise exception 'price_locked' using errcode = 'P0001';
  end if;
  return new;
end
$$;

create trigger cars_price_lock
  before update of price on cars
  for each row execute function cars_guard_price();
