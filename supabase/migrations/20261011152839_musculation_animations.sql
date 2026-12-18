alter table public.exercices
  add column animation text null check (animation is null or animation ~ '^[a-z0-9-]{1,60}$');

-- données de contenu omises (non versionnées)
