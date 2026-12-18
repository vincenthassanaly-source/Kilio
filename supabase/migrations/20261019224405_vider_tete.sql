create table feuilles_vidage (
  jour date primary key,
  traits jsonb not null default '[]'::jsonb check (jsonb_typeof(traits) = 'array'),
  hauteur integer not null default 2000 check (hauteur between 1 and 60000),
  apercu_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table feuilles_vidage enable row level security;

alter table reglages_briefing
  add column vidage_actif boolean not null default false,
  add column vidage_heure time not null default '21:00',
  add column vidage_dernier_envoi date;

insert into storage.buckets (id, name, public)
values ('vider-tete', 'vider-tete', false)
on conflict (id) do nothing;
