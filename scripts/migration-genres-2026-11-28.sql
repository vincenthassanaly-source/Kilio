-- Module Films : catégories (genres TMDB) mémorisées pour chaque titre de la liste.
-- `genres` contient les ids de genre TMDB (les noms viennent de la liste officielle,
-- différente pour les films et les séries). NULL = pas encore renseigné (à compléter
-- avec scripts/backfill-genres-films.mjs) ; '{}' = TMDB ne donne aucun genre.
-- Idempotente : peut être rejouée sans danger.

begin;

alter table films_watchlist add column if not exists genres integer[];

create index if not exists idx_films_watchlist_genres on films_watchlist using gin (genres);

commit;
