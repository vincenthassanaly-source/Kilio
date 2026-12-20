create table taches (
  id uuid primary key default gen_random_uuid(),
  titre text not null,
  echeance date,
  fait boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_taches_echeance on taches(echeance);

create trigger trg_taches_updated_at
  before update on taches
  for each row execute function set_updated_at();
