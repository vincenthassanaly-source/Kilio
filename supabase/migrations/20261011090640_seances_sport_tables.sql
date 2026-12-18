create table public.creneaux_seance (
  id uuid primary key default gen_random_uuid(),
  jour_semaine smallint not null check (jour_semaine between 0 and 6),
  heure time not null default '18:00',
  type text not null check (char_length(btrim(type)) between 1 and 40),
  actif boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.creneaux_seance enable row level security;

create table public.seances (
  id uuid primary key default gen_random_uuid(),
  creneau_id uuid references public.creneaux_seance(id) on delete set null,
  date_prevue text not null check (date_prevue ~ '^\d{4}-\d{2}-\d{2}$'),
  date text not null check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  heure time not null,
  type text not null,
  statut text not null default 'prevue' check (statut in ('prevue', 'faite')),
  reportee boolean not null default false,
  rappel_envoye_le timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (creneau_id, date_prevue)
);
create index seances_date_idx on public.seances (date);
alter table public.seances enable row level security;

create trigger trg_seances_updated_at
  before update on public.seances
  for each row execute function public.set_updated_at();

alter table public.reglages_briefing
  add column if not exists seances_rappel_actif boolean not null default true;
