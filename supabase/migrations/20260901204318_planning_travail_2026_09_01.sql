drop table if exists horaires_travail;

create table horaires_travail_creneaux (
  id bigint generated always as identity primary key,
  jour_semaine smallint not null check (jour_semaine between 0 and 6), -- getDay() : 0 = dimanche ... 6 = samedi
  heure_debut time not null,
  heure_fin time not null check (heure_fin > heure_debut),
  frequence text not null default 'toutes_les_semaines'
    check (frequence in ('toutes_les_semaines', 'une_semaine_sur_deux')),
  semaine_reference date,
  updated_at timestamptz not null default now()
);

create trigger set_updated_at
  before update on horaires_travail_creneaux
  for each row execute function set_updated_at();

-- données de contenu omises (non versionnées)
