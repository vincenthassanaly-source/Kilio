create table if not exists public.rappels_repos (
  id text primary key default 'courant',
  fin_a timestamptz not null,
  titre text not null default 'Repos terminé',
  corps text not null default '',
  url text not null default '/musculation/seance',
  envoye boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.rappels_repos enable row level security;

select cron.schedule(
  'rappel-repos',
  '5 seconds',
  $$
  select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/envoyer-rappel-repos',
      headers := jsonb_build_object(
        'Content-type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key')
      ),
      body := '{}'::jsonb
  ) as request_id
  where exists (
    select 1 from public.rappels_repos
    where not envoye and fin_a <= now() + interval '6 seconds'
  );
  $$
);

select cron.schedule(
  'purge-historique-cron',
  '15 4 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '2 days'; $$
);
