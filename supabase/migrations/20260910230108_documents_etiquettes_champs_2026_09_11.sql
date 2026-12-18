alter table etiquettes
  add column type_champs text not null default 'standard'
  check (type_champs in ('standard', 'recto_verso', 'periode_mensuelle'));

-- données de contenu omises (non versionnées)

alter table documents
  add column periode_mois date null;

alter table document_fichiers
  add column role text null check (role in ('recto', 'verso'));
