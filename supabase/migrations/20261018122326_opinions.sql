create table opinions_idees (
  id uuid primary key default gen_random_uuid(),
  position text not null check (length(btrim(position)) > 0),
  theme text,
  conviction text not null default 'plutot'
    check (conviction in ('hesitant', 'plutot', 'certain')),
  arguments_pour text not null default '',
  arguments_contre text not null default '',
  source text not null default '',
  score_economique smallint check (score_economique between -2 and 2),
  score_societal smallint check (score_societal between -2 and 2),
  score_autorite smallint check (score_autorite between -2 and 2),
  score_ecologie smallint check (score_ecologie between -2 and 2),
  score_identite smallint check (score_identite between -2 and 2),
  statut text not null default 'brouillon'
    check (statut in ('brouillon', 'validee', 'rejetee')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_opinions_idees_statut on opinions_idees(statut, created_at desc);

create table opinions_versions (
  id uuid primary key default gen_random_uuid(),
  idee_id uuid not null references opinions_idees(id) on delete cascade,
  position text not null,
  theme text,
  conviction text not null,
  arguments_pour text not null default '',
  arguments_contre text not null default '',
  source text not null default '',
  score_economique smallint,
  score_societal smallint,
  score_autorite smallint,
  score_ecologie smallint,
  score_identite smallint,
  created_at timestamptz not null default now()
);

create index idx_opinions_versions_idee_id on opinions_versions(idee_id, created_at desc);

alter table opinions_idees enable row level security;
alter table opinions_versions enable row level security;
