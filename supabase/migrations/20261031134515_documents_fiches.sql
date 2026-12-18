create table documents_fiches (
  document_id uuid primary key references documents (id) on delete cascade,
  contenu text not null,
  signature text not null,
  updated_at timestamptz not null default now()
);
alter table documents_fiches enable row level security;
