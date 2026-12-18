create table public.jours_libres (
  date text primary key check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  created_at timestamptz not null default now()
);
alter table public.jours_libres enable row level security;

alter table public.reglages_briefing
  add column if not exists alerte_kcal_actif boolean not null default true,
  add column if not exists alerte_kcal_dernier_envoi date,
  add column if not exists rappel_saisie_actif boolean not null default true,
  add column if not exists rappel_saisie_heure time not null default '20:00',
  add column if not exists rappel_saisie_dernier_envoi date;
