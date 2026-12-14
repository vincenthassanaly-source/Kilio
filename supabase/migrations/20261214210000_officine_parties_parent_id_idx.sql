-- Index de la clé étrangère signalée sans index par les conseils Supabase
-- (unindexed_foreign_keys) : officine_parties.parent_id (partie d'origine d'une copie).
-- Sans lui, supprimer une partie oblige Postgres à parcourir toute la table pour appliquer
-- `on delete set null` sur ses copies. Additif uniquement : aucune donnée n'est touchée.
-- À exécuter hors transaction (CONCURRENTLY n'est pas permis dans un bloc BEGIN).
CREATE INDEX CONCURRENTLY IF NOT EXISTS officine_parties_parent_id_idx
  ON public.officine_parties (parent_id);
