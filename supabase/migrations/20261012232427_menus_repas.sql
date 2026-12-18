create table public.menus_repas (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  moment public.moment_repas not null,
  aliment_id uuid references public.aliments(id) on delete cascade,
  recette_id uuid references public.recettes(id) on delete cascade,
  quantite numeric not null check (quantite > 0),
  mange boolean not null default false,
  journal_repas_id uuid references public.journal_repas(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint menus_repas_un_seul_contenu check ((aliment_id is null) <> (recette_id is null))
);

create index menus_repas_date_idx on public.menus_repas (date);

alter table public.menus_repas enable row level security;
