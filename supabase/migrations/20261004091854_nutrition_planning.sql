create table if not exists nutrition_planning (
  id smallint primary key default 1 check (id = 1),
  jours_entrainement smallint[] not null default '{}'
    check (jours_entrainement <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  updated_at timestamptz not null default now()
);

create or replace trigger nutrition_planning_set_updated_at
  before update on nutrition_planning
  for each row execute function set_updated_at();

alter table nutrition_planning enable row level security;
