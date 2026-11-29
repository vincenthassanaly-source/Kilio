-- Annule migration-wishlist-2026-11-29.sql. Le bucket `wishlist-images` n'est
-- pas supprimable en SQL : le vider puis le supprimer depuis le tableau de bord
-- Supabase (Storage) si besoin.

begin;
drop table if exists wishlist_items;
commit;
