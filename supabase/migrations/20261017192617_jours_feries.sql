create table if not exists jours_feries (
  date text primary key check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  nom text not null,
  created_at timestamptz not null default now()
);

alter table jours_feries enable row level security;
