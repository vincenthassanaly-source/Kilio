-- Captures : ce qui est tapé dans la barre « Ajoute… » de l'accueil, gardé tel
-- quel jusqu'à ce que Vincent le classe (tâche, événement, note, courses…).
-- Pas de user_id (app mono-utilisateur) ; RLS activée sans politique, comme les
-- autres tables (l'app passe par la clé service role).
--
-- À appliquer AVANT de déployer le code : sans la table, l'accueil s'affiche et
-- les captures restent sur le téléphone, mais rien n'est envoyé ni classé.
--
-- `id` est généré par le téléphone : renvoyer deux fois la même capture (retour
-- du réseau) ne crée pas de doublon.
-- `propositions` : une entrée par chose à classer trouvée dans la phrase,
--   { "id": uuid, "element": {…}, "classement": null | { "destination", "ids", … } }
--   (voir src/lib/captures/compute.ts). Le jsonb évite une migration par nouvelle
--   destination : la liste des destinations vit dans le code. L'id d'une
--   proposition est aussi celui de l'élément créé (tâche, événement, note), donc
--   un « Valider » rejoué ne crée rien en double.
-- `revision` : verrou optimiste, deux écritures simultanées ne s'écrasent pas.
-- `analyse_demandee_le` : appel à Gemini en cours (deux onglets n'en font qu'un).
-- `classee_le` : tout est classé. La ligne reste (annulation, rejeu tardif de la
--   file hors ligne qui la recréerait sinon) ; rien n'expire.

begin;

create table public.captures (
  id uuid primary key default gen_random_uuid(),
  texte text not null,
  etat_analyse text not null default 'a_analyser',
  analyse_demandee_le timestamptz,
  propositions jsonb not null default '[]'::jsonb,
  revision integer not null default 0,
  classee_le timestamptz,
  created_at timestamptz not null default now(),
  constraint captures_texte_check check (length(btrim(texte)) between 1 and 5000),
  constraint captures_etat_analyse_check check (etat_analyse in ('a_analyser', 'analysee', 'quota', 'echec')),
  constraint captures_propositions_check check (jsonb_typeof(propositions) = 'array')
);

-- L'accueil ne lit que ce qui reste à classer.
create index idx_captures_a_classer on public.captures (created_at desc) where classee_le is null;

alter table public.captures enable row level security;

commit;
