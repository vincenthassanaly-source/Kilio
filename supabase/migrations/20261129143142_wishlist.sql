create table wishlist_items (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(btrim(nom)) > 0),
  prix_estime numeric(10, 2) check (prix_estime is null or prix_estime >= 0),
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_wishlist_items_created_at on wishlist_items (created_at desc);

alter table wishlist_items enable row level security;

insert into storage.buckets (id, name, public)
values ('wishlist-images', 'wishlist-images', true)
on conflict do nothing;
