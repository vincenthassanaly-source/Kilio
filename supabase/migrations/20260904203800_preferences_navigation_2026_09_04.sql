-- Préférences de navigation personnalisables par l'utilisateur : ordre de la
-- grille "Plus" et 4 emplacements épinglés en barre du bas. Table
-- singleton (id fixé à 1), cohérent avec le reste de Kilio (mono-
-- utilisateur, sans RLS). set_updated_at() réutilisée, non redéfinie.

create table preferences_navigation (
  id int primary key default 1,
  ordre_grille_plus text[] not null default '{}',
  modules_barre_basse text[] not null default array['/', '/nutrition', '/taches', '/habitudes'],
  updated_at timestamptz not null default now(),
  constraint preferences_navigation_singleton check (id = 1),
  constraint preferences_navigation_barre_basse_4_slots check (array_length(modules_barre_basse, 1) = 4)
);

create trigger trg_preferences_navigation_updated_at
  before update on preferences_navigation
  for each row execute function set_updated_at();

-- données de contenu omises (non versionnées)
