alter table wishlist_items
  add column etiquettes text[] not null default '{}',
  add column pour text check (pour is null or length(btrim(pour)) > 0);
