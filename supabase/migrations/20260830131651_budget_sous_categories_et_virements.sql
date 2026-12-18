alter table categories_budget
  add column categorie_parent_id uuid references categories_budget(id) on delete cascade;

create index idx_categories_budget_parent on categories_budget(categorie_parent_id);

alter table transactions
  add column compte_destination_id uuid
    constraint transactions_compte_destination_id_fkey
    references comptes(id) on delete cascade,
  alter column categorie_id drop not null;

create index idx_transactions_compte_destination_id on transactions(compte_destination_id);

alter table transactions
  add constraint transactions_virement_coherence check (
    (
      type = 'virement'
      and categorie_id is null
      and compte_destination_id is not null
      and compte_destination_id <> compte_id
    )
    or
    (
      type in ('depense', 'revenu')
      and categorie_id is not null
      and compte_destination_id is null
    )
  );
