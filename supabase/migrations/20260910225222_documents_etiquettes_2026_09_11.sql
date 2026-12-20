create table etiquettes (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_etiquettes_updated_at
  before update on etiquettes
  for each row execute function set_updated_at();

alter table documents
  add column etiquette_id uuid references etiquettes(id) on delete set null;

create index idx_documents_etiquette_id on documents(etiquette_id);

-- données de contenu omises (non versionnées)
