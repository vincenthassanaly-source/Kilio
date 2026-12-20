alter table public.taches
  drop constraint if exists taches_rappel_minutes_check,
  add constraint taches_rappel_minutes_check check (rappel_minutes is null or rappel_minutes in (0, 5, 15, 30, 60, 1440));

alter table public.evenements
  drop constraint if exists evenements_rappel_minutes_check,
  add constraint evenements_rappel_minutes_check check (rappel_minutes is null or rappel_minutes in (0, 5, 15, 30, 60, 1440));
