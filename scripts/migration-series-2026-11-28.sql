-- Module Films : ajout des séries à la liste « à voir / vus ».
-- Un id TMDB n'est unique qu'à l'intérieur d'un type (un film et une série peuvent
-- porter le même numéro) : la clé primaire devient (tmdb_id, media). Les films déjà
-- présents prennent media = 'film'. Idempotente : peut être rejouée sans danger.

begin;

alter table films_watchlist
  add column if not exists media text not null default 'film'
  check (media in ('film', 'serie'));

alter table films_watchlist drop constraint if exists films_watchlist_pkey;
alter table films_watchlist add primary key (tmdb_id, media);

create index if not exists idx_films_watchlist_media on films_watchlist(media, statut, created_at desc);

commit;
