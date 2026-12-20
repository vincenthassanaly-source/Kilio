alter table taches drop constraint taches_rappel_minutes_check;

alter table taches
  add constraint taches_rappel_minutes_check
  check (rappel_minutes is null or rappel_minutes in (5, 15, 30, 60, 1440));
