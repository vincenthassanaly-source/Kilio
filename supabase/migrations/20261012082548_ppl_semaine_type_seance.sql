alter table public.entrainements
  add column if not exists type_seance text null
  check (type_seance is null or type_seance in ('LEGS', 'PUSH', 'PULL'));

update public.entrainements e
set type_seance = r.type_seance
from public.routines r
where e.routine_id = r.id
  and e.type_seance is null
  and r.type_seance is not null;

create index if not exists entrainements_type_seance_date_idx on public.entrainements (date, type_seance);
