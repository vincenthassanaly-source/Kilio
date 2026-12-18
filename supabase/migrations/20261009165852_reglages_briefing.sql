create table public.reglages_briefing (
  id smallint primary key default 1,
  actif boolean not null default true,
  heure time not null default '07:30',
  dernier_envoi date null,
  updated_at timestamptz not null default now(),
  constraint reglages_briefing_singleton check (id = 1)
);

alter table public.reglages_briefing enable row level security;

create trigger trg_reglages_briefing_updated_at
  before update on public.reglages_briefing
  for each row execute function public.set_updated_at();

insert into public.reglages_briefing (id, actif, heure) values (1, true, '07:30');
