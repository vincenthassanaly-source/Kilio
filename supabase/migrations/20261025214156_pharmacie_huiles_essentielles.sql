create table public.pharma_he_huiles (
  id uuid primary key default gen_random_uuid(),
  nom_fr text not null check (length(btrim(nom_fr)) > 0),
  nom_latin text,
  famille text,
  partie_distillee text,
  chemotype text,
  indications text[] not null default '{}',
  proprietes text[] not null default '{}',
  voies text[] not null default '{}'
    check (voies <@ array['orale','cutanee','diffusion','inhalation','bain']::text[]),
  dermocaustique boolean not null default false,
  photosensibilisante boolean not null default false,
  precautions text[] not null default '{}'
    check (precautions <@ array['grossesse','allaitement','enfant','epilepsie','asthme','hypertension','anticoagulants']::text[]),
  precautions_details text,
  dosage text,
  mode_emploi text,
  notes text,
  sources text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.pharma_he_huiles enable row level security;

alter table public.pharma_cartes
  add column huile_id uuid references public.pharma_he_huiles(id) on delete cascade,
  add column he_type text;

alter table public.pharma_cartes drop constraint pharma_cartes_source;
alter table public.pharma_cartes add constraint pharma_cartes_source
  check (notion_id is not null or molecule_id is not null or huile_id is not null);

alter table public.pharma_cartes
  add constraint pharma_cartes_huile_type_unique unique (huile_id, he_type);
