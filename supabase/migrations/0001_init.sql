create table cars (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'draft' check (status in ('draft','approved','pulled')),
  play_date date, position smallint check (position between 1 and 5),
  title text not null default '', city text, district text, listed_on date,
  specs jsonb not null default '{}'::jsonb, description text not null default '',
  photos jsonb not null default '[]'::jsonb,       -- [{path,width,height}]
  source_paths jsonb not null default '[]'::jsonb, -- originals in 'uploads'
  ai_warnings jsonb not null default '[]'::jsonb,
  price bigint check (price > 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index cars_slot on cars (play_date, position) where play_date is not null;

create table guesses (
  player_id uuid not null, car_id uuid not null references cars(id) on delete cascade,
  guess bigint not null check (guess > 0), multiplier double precision not null check (multiplier >= 1),
  created_at timestamptz not null default now(), primary key (player_id, car_id)
);

-- daily scores are computed, not stored, so pulling a car recalculates automatically
create function day_scores(d date) returns table (player_id uuid, score double precision)
language sql stable as $$
  with day_cars as (select id from cars where play_date = d and status = 'approved')
  select g.player_id, exp(avg(ln(g.multiplier)))
  from guesses g join day_cars c on c.id = g.car_id
  group by g.player_id
  having count(*) = (select count(*) from day_cars)
$$;

alter table cars enable row level security;
alter table guesses enable row level security;   -- no policies: service role only

insert into storage.buckets (id, name, public) values ('photos','photos',true), ('uploads','uploads',false);
