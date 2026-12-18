alter table opinions_propositions
  add column if not exists explication_concret text not null default '' check (length(explication_concret) <= 600),
  add column if not exists explication_pour text not null default '' check (length(explication_pour) <= 600),
  add column if not exists explication_contre text not null default '' check (length(explication_contre) <= 600);
