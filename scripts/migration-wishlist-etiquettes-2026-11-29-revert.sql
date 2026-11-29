-- Annule migration-wishlist-etiquettes-2026-11-29.sql (les étiquettes et les
-- destinataires saisis sont perdus).

begin;

alter table wishlist_items
  drop column if exists etiquettes,
  drop column if exists pour;

commit;
