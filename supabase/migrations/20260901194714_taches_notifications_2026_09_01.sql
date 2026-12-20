alter table taches
  add column toute_la_journee boolean not null default false,
  add column rappel_minutes integer null,
  add column rappel_envoye_le timestamptz null;

alter table taches
  add constraint taches_rappel_minutes_check
  check (rappel_minutes is null or rappel_minutes in (5, 15, 30));

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create extension if not exists pg_net;
