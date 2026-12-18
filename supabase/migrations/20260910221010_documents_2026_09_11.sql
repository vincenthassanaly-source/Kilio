insert into storage.buckets (id, name, public)
values ('documents-fichiers', 'documents-fichiers', true);

create policy "documents_fichiers_select"
  on storage.objects for select
  using (bucket_id = 'documents-fichiers');

create policy "documents_fichiers_insert"
  on storage.objects for insert
  with check (bucket_id = 'documents-fichiers');

create policy "documents_fichiers_delete"
  on storage.objects for delete
  using (bucket_id = 'documents-fichiers');

create table documents (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  categorie text check (
    categorie is null
    or categorie in ('Identité', 'Véhicule', 'Logement', 'Santé', 'Assurance', 'Autre')
  ),
  fichier_url text not null,
  fichier_type text not null check (fichier_type in ('image', 'pdf')),
  date_echeance date null,
  notes text null,
  derniere_alerte_envoyee_le date null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_documents_updated_at
  before update on documents
  for each row execute function set_updated_at();

create index idx_documents_date_echeance on documents(date_echeance);
