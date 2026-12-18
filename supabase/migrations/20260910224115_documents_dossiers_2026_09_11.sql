create table dossiers (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  parent_id uuid references dossiers(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_dossiers_updated_at
  before update on dossiers
  for each row execute function set_updated_at();

create index idx_dossiers_parent_id on dossiers(parent_id);

create table documents_dossiers (
  document_id uuid not null references documents(id) on delete cascade,
  dossier_id uuid not null references dossiers(id) on delete cascade,
  primary key (document_id, dossier_id)
);

create index idx_documents_dossiers_dossier_id on documents_dossiers(dossier_id);
