-- Index des clés étrangères signalées sans index par les conseils Supabase
-- (unindexed_foreign_keys) : entrainements.routine_id, menus_repas.aliment_id et
-- menus_repas.recette_id. Sans eux, supprimer une routine, un aliment ou une
-- recette oblige Postgres à parcourir toute la table enfant pour appliquer la
-- règle de la clé étrangère. Additif uniquement : aucune donnée n'est touchée.
-- À exécuter hors transaction (CONCURRENTLY n'est pas permis dans un bloc BEGIN).
CREATE INDEX CONCURRENTLY IF NOT EXISTS entrainements_routine_id_idx
  ON public.entrainements (routine_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS menus_repas_aliment_id_idx
  ON public.menus_repas (aliment_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS menus_repas_recette_id_idx
  ON public.menus_repas (recette_id);
