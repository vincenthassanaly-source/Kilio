-- Annule migration-officine-parties-2026-11-29.sql. Supprime toutes les parties.

begin;
drop function if exists officine_forker_partie(uuid, integer, text);
drop function if exists officine_revenir_semaine(uuid, integer);
drop function if exists officine_avancer_semaine(uuid, integer, jsonb, jsonb, jsonb);
drop function if exists officine_creer_partie(text, text, bigint, date, jsonb, jsonb);
drop function if exists officine_verifier_ecritures(jsonb);
drop table if exists officine_ecritures;
drop table if exists officine_rapports;
drop table if exists officine_etats;
drop table if exists officine_parties;
commit;
