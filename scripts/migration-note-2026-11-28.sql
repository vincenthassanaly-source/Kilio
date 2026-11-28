-- Module Films : note TMDB (sur 10) mémorisée pour chaque titre de la liste, pour trier par note.
-- NULL = pas encore renseignée (à compléter avec scripts/backfill-genres-films.mjs).
-- Idempotente : peut être rejouée sans danger.

begin;

alter table films_watchlist add column if not exists note numeric(3, 1);

commit;
