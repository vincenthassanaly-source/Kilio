-- Module Officine, jalon 1 : catalogue de médicaments (global, partagé par
-- toutes les parties). Alimenté par `scripts/import-bdpm.ts` à partir de la
-- base de données publique des médicaments (BDPM) : une ligne par boîte
-- (CIP13) remboursable en vente. Les montants sont des centimes entiers.
-- Pas de user_id (app mono-utilisateur) ; RLS activée sans politique, comme les
-- autres tables (l'app et le script passent par la clé service role).
--
-- `pfht_cts` est reconstitué (la BDPM ne publie que le prix TTC) ; `ecart_prix_cts`
-- garde l'écart du modèle de prix (0 ou 1 centime attendu). `import_id` identifie
-- le chargement : le script supprime les lignes d'un chargement antérieur.

begin;

create table officine_catalogue_produits (
  cip13 text primary key check (cip13 ~ '^[0-9]{13}$'),
  cis text not null,
  libelle text not null,
  denomination text not null,
  titulaire text,
  prix_medicament_cts integer not null check (prix_medicament_cts > 0),
  honoraire_cts integer not null check (honoraire_cts >= 0),
  prix_public_cts integer not null check (prix_public_cts > 0),
  pfht_cts integer not null check (pfht_cts >= 0),
  ecart_prix_cts smallint not null default 0 check (ecart_prix_cts between 0 and 1),
  taux_remboursement smallint check (taux_remboursement is null or taux_remboursement between 0 and 100),
  groupe_generique text,
  type_generique text check (
    type_generique is null
    or type_generique in ('princeps', 'generique', 'complement_posologique', 'generique_substituable')
  ),
  categorie_remise text not null check (categorie_remise in ('generique', 'biosimilaire', 'autre_remboursable')),
  rupture text check (rupture is null or rupture in ('rupture', 'tension')),
  poids_demande real not null default 0 check (poids_demande >= 0),
  source_poids text not null check (source_poids in ('open_medic', 'estime')),
  import_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_officine_catalogue_cis on officine_catalogue_produits (cis);
create index idx_officine_catalogue_groupe on officine_catalogue_produits (groupe_generique);
create index idx_officine_catalogue_poids on officine_catalogue_produits (poids_demande desc);

alter table officine_catalogue_produits enable row level security;

-- Une seule ligne : traçabilité du dernier chargement (obligation de licence BDPM :
-- citer la source et la date de mise à jour des données).
create table officine_catalogue_meta (
  id smallint primary key default 1 check (id = 1),
  date_bdpm date not null,
  importe_le timestamptz not null default now(),
  nb_produits integer not null,
  nb_rejets integer not null,
  taille_selection integer not null,
  source_poids text not null check (source_poids in ('open_medic', 'estime')),
  import_id text not null
);

alter table officine_catalogue_meta enable row level security;

commit;
