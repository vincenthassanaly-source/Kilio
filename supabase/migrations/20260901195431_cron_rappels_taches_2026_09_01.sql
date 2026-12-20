create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- Secrets Vault : valeurs remplacées par des placeholders (dépôt public).
select vault.create_secret('<PROJECT_URL>', 'project_url');
select vault.create_secret(
  '<PUBLISHABLE_KEY>',
  'publishable_key'
);

select cron.schedule(
  'rappels-taches',
  '* * * * *',
  $$
  select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/envoyer-rappels-taches',
      headers := jsonb_build_object(
        'Content-type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key')
      ),
      body := '{}'::jsonb
  ) as request_id;
  $$
);
