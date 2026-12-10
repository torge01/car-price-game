-- A removed ("pulled") car no longer holds its day + position, so the owner can put a replacement there.
-- The pulled row keeps its play_date/position (history; its guesses stay attached) and is already ignored by the game
-- and by scoring (approved cars only). Still at most one draft/approved car per slot.
drop index if exists cars_slot;
create unique index cars_slot on cars (play_date, position) where play_date is not null and status <> 'pulled';
