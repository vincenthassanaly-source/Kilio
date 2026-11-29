-- Annule migration-officine-catalogue-2026-11-29.sql.

begin;
drop table if exists officine_catalogue_meta;
drop table if exists officine_catalogue_produits;
commit;
