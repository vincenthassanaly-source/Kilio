create table contacts (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(btrim(nom)) > 0),
  role text check (role is null or length(btrim(role)) > 0),
  telephone text,
  email text,
  adresse text,
  ville text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_contacts_nom on contacts (lower(nom));
create index idx_contacts_role on contacts (lower(role));
alter table contacts enable row level security;
-- données de contenu omises (non versionnées)
