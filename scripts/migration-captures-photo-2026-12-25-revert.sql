-- Annule migration-captures-photo-2026-12-25.sql. Les captures photo restent dans
-- la table, comme un simple texte ; les photos déjà gardées dans Documents ou
-- Collection ne sont pas touchées.
--
-- Le bucket `captures-photos` ne se supprime pas en SQL (Supabase bloque tout
-- delete direct sur storage.*) : le vider puis le supprimer depuis Storage. IRRÉVERSIBLE
-- pour les photos pas encore gardées.

begin;

alter table public.captures
  drop constraint if exists captures_photo_gardee_check,
  drop column if exists photo_gardee,
  drop column if exists photo_path;

commit;
