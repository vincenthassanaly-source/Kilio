# Migrations Supabase

Ces fichiers reproduisent l'historique de migrations **déjà appliqué** en base (projet Kilio).
Ils servent à reconstruire le schéma, pas à être rejoués sur la production : **ne pas les rejouer sur la prod**.

- Les données de contenu (catalogues, seeds, informations personnelles) ont été omises
  et remplacées par `-- données de contenu omises (non versionnées)`.
- Les secrets Vault des tâches pg_cron sont remplacés par des placeholders (`<PROJECT_URL>`, `<PUBLISHABLE_KEY>`).
- Les fichiers `20261114160000_*`, `20261214200000_*` et `20261214210000_*` sont antérieurs à cet import et inchangés.

Pour toute future migration : l'appliquer via `apply_migration` **et** ajouter le fichier correspondant ici
(même version et même nom que côté base).
