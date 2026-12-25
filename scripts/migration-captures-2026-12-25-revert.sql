-- Annule migration-captures-2026-12-25.sql. IRRÉVERSIBLE : les captures pas
-- encore classées sont perdues (les éléments déjà créés, eux, restent).

begin;
drop table if exists public.captures;
commit;
