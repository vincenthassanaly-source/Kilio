create table horaires_travail_exceptions (
  id bigint generated always as identity primary key,
  date date not null,
  heure_debut time not null,
  heure_fin time not null check (heure_fin > heure_debut),
  updated_at timestamptz not null default now()
);

create trigger horaires_travail_exceptions_set_updated_at
  before update on horaires_travail_exceptions
  for each row execute function set_updated_at();
