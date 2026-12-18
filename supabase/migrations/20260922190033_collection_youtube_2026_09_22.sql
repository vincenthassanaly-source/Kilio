alter table collection_items
  drop constraint collection_items_type_check,
  add constraint collection_items_type_check check (type in ('photo', 'tiktok', 'youtube'));
