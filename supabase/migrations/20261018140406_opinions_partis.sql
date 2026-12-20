create table opinions_partis (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(btrim(nom)) > 0),
  sigle text not null default '',
  created_at timestamptz not null default now()
);

create unique index idx_opinions_partis_nom on opinions_partis (lower(nom));

create table opinions_programmes (
  id uuid primary key default gen_random_uuid(),
  parti_id uuid not null references opinions_partis(id) on delete cascade,
  echeance text not null check (length(btrim(echeance)) > 0),
  date_programme date,
  created_at timestamptz not null default now()
);

create index idx_opinions_programmes_parti
  on opinions_programmes(parti_id, date_programme desc nulls last, created_at desc);

create table opinions_propositions (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references opinions_programmes(id) on delete cascade,
  position text not null check (length(btrim(position)) > 0),
  theme text not null,
  score_economique smallint check (score_economique between -2 and 2),
  score_societal smallint check (score_societal between -2 and 2),
  score_autorite smallint check (score_autorite between -2 and 2),
  score_ecologie smallint check (score_ecologie between -2 and 2),
  score_identite smallint check (score_identite between -2 and 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_opinions_propositions_programme on opinions_propositions(programme_id);

create table opinions_priorites (
  theme text primary key,
  niveau text not null check (niveau in ('secondaire', 'normal', 'prioritaire')),
  updated_at timestamptz not null default now()
);

alter table opinions_idees
  add column proposition_id uuid references opinions_propositions(id) on delete set null;

create index idx_opinions_idees_proposition on opinions_idees(proposition_id);

alter table opinions_partis enable row level security;
alter table opinions_programmes enable row level security;
alter table opinions_propositions enable row level security;
alter table opinions_priorites enable row level security;
