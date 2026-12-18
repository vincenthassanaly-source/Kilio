create type type_periode_budget as enum ('hebdomadaire', 'mensuel', 'annuel');

alter table budgets
  add column type_periode type_periode_budget not null default 'mensuel';

alter table budgets drop constraint budgets_periode_premier_jour;

alter table budgets add constraint budgets_periode_calee check (
  case type_periode
    when 'hebdomadaire' then periode = date_trunc('week', periode)::date
    when 'mensuel' then periode = date_trunc('month', periode)::date
    when 'annuel' then periode = date_trunc('year', periode)::date
  end
);

alter table budgets drop constraint budgets_categorie_periode_key;
alter table budgets add constraint budgets_categorie_periode_type_key
  unique (categorie_id, periode, type_periode);
