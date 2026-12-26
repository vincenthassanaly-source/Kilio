create table public.memo_fiches (
  id uuid primary key default gen_random_uuid(),
  titre text not null check (length(btrim(titre)) > 0),
  categorie text not null default '',
  contenu text not null default '',
  lignes jsonb not null default '[]'::jsonb check (jsonb_typeof(lignes) = 'array'),
  concentrations jsonb not null default '[]'::jsonb check (jsonb_typeof(concentrations) = 'array'),
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array'),
  source_libelle text not null default '',
  source_url text not null default '',
  a_verifier boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memo_revisions (
  fiche_id uuid not null references public.memo_fiches(id) on delete cascade,
  cle text not null,
  reponse text not null,
  echeance timestamptz not null default now(),
  intervalle_jours integer not null default 0,
  facilite numeric not null default 2.5,
  repetitions integer not null default 0,
  dernier_passage timestamptz,
  primary key (fiche_id, cle)
);

alter table public.memo_fiches enable row level security;
alter table public.memo_revisions enable row level security;
revoke all on public.memo_fiches, public.memo_revisions from anon, authenticated;
