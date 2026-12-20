create type public.categorie_skill as enum ('dev', 'design', 'produit', 'livraison', 'contenu');

create table public.skills_catalogue (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique,
  categorie public.categorie_skill not null,
  description text not null,
  exemples text[] not null default '{}',
  ordre integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.skills_catalogue enable row level security;
