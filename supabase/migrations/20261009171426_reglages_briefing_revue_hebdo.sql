alter table public.reglages_briefing
  add column if not exists revue_actif boolean not null default true,
  add column if not exists revue_jour smallint not null default 0,
  add column if not exists revue_heure time not null default '18:00',
  add column if not exists revue_dernier_envoi date;

alter table public.reglages_briefing
  drop constraint if exists reglages_briefing_revue_jour_check,
  add constraint reglages_briefing_revue_jour_check check (revue_jour between 0 and 6);
