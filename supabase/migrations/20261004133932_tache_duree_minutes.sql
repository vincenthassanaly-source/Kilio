alter table taches
  add column if not exists duree_minutes integer null
  check (duree_minutes is null or (duree_minutes >= 1 and duree_minutes <= 1440));
