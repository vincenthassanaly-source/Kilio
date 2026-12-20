alter table films_watchlist
  add column if not exists media text not null default 'film'
  check (media in ('film', 'serie'));
alter table films_watchlist drop constraint if exists films_watchlist_pkey;
alter table films_watchlist add primary key (tmdb_id, media);
create index if not exists idx_films_watchlist_media on films_watchlist(media, statut, created_at desc);
