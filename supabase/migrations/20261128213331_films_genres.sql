alter table films_watchlist add column if not exists genres integer[];
create index if not exists idx_films_watchlist_genres on films_watchlist using gin (genres);
