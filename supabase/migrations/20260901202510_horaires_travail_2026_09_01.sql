create table horaires_travail (
  jour_semaine smallint primary key check (jour_semaine between 0 and 6),
  heure_debut time,
  heure_fin time,
  updated_at timestamptz not null default now()
);

create trigger horaires_travail_set_updated_at
  before update on horaires_travail
  for each row execute function set_updated_at();

-- données de contenu omises (non versionnées)
