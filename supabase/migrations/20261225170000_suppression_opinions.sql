-- Retrait du module Opinions (25/12/2026), sans export des données.
-- À appliquer une fois la version sans le module déployée.
-- L'ordre suit les clés étrangères (enfants d'abord) ; pas de `cascade`, pour
-- échouer si un objet inattendu dépend de ces tables.
drop table if exists opinions_versions;
drop table if exists opinions_idees;
drop table if exists opinions_priorites;
drop table if exists opinions_propositions;
drop table if exists opinions_programmes;
drop table if exists opinions_partis;
