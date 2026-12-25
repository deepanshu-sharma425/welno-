create table if not exists workouts (
  device text not null,              -- 'user:<id>'. Everything belongs to an account.
  id text not null,
  started_at timestamptz not null,
  data jsonb not null,
  primary key (device, id)
);
create index if not exists workouts_device_started on workouts (device, started_at desc);
create table if not exists coach_usage (
  device text not null,              -- '*' holds the total for everyone
  day date not null default current_date,
  requests int not null default 1,
  primary key (device, day)
);
create table if not exists routines (
  device text primary key,
  data jsonb not null                -- the phone's full list of custom routines
);
create table if not exists food_days (
  device text not null,              -- same owner key as workouts
  day date not null,
  data jsonb not null,               -- everything eaten that day
  primary key (device, day)
);
create table if not exists custom_foods (
  device text primary key,
  data jsonb not null
);
create table if not exists profiles (
  device text primary key,
  data jsonb not null                -- body weight, goal, gym days, units and food goals
);
create table if not exists saved_meals (
  device text primary key,
  data jsonb not null
);
create table if not exists sets (
  device text not null,              -- same owner key as workouts
  id text not null,                  -- workout/exercise/set/part, made on the phone, so resending changes nothing
  workout_id text not null,
  title text not null,
  started_at timestamptz not null,
  exercise text not null,
  set_no int not null,
  part_no int not null,              -- 1 is the set itself; later parts are drops
  reps int not null,
  kg real not null,
  seconds int not null,
  changed_at bigint not null,        -- phone clock in ms; the newest version of a set wins
  deleted boolean not null default false,
  primary key (device, id)
);
create index if not exists sets_device_started on sets (device, started_at desc);
