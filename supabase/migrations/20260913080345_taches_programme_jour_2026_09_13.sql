alter table taches add column programme_jour boolean not null default false;

select cron.schedule(
  'suppression-taches-programme-jour',
  '05 0 * * *',
  $$
  delete from taches
  where programme_jour = true
    and fait = false
    and echeance < current_date;
  $$
);
