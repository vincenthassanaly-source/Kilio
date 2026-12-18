create table documents_descriptions (
  document_id uuid primary key references documents (id) on delete cascade,
  contenu jsonb not null,
  signature text not null,
  updated_at timestamptz not null default now()
);

alter table documents_descriptions enable row level security;
