alter table journal_repas
  add column description text,
  add column kcal numeric(7,2) check (kcal >= 0),
  add column proteines_g numeric(6,2) check (proteines_g >= 0),
  add column glucides_g numeric(6,2) check (glucides_g >= 0),
  add column lipides_g numeric(6,2) check (lipides_g >= 0),
  add column source text not null default 'manuel' check (source in ('ia', 'manuel'));

alter table journal_repas
  alter column quantite drop not null;

alter table journal_repas
  drop constraint journal_repas_aliment_xor_recette;

alter table journal_repas
  add constraint journal_repas_source_xor check (
    (aliment_id is not null)::int + (recette_id is not null)::int + (kcal is not null)::int = 1
  );

alter table journal_repas
  add constraint journal_repas_quantite_requise check (
    (quantite is not null) = (aliment_id is not null or recette_id is not null)
  );

alter table journal_repas
  add constraint journal_repas_libre_champs_requis check (
    (kcal is not null) =
    (description is not null and proteines_g is not null and glucides_g is not null and lipides_g is not null)
  );
