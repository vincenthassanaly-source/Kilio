alter table collection_items
  add column type text not null default 'photo' check (type in ('photo', 'tiktok')),
  add column thumbnail_url text;
