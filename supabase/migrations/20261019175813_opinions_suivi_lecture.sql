alter table opinions_propositions
  add column lu boolean not null default false,
  add column favori boolean not null default false;
