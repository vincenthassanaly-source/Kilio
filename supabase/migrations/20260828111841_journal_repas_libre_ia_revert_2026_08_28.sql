alter table journal_repas
  drop constraint journal_repas_libre_champs_requis;

alter table journal_repas
  drop constraint journal_repas_quantite_requise;

alter table journal_repas
  drop constraint journal_repas_source_xor;

alter table journal_repas
  add constraint journal_repas_aliment_xor_recette check (
    (aliment_id is not null)::int + (recette_id is not null)::int = 1
  );

alter table journal_repas
  alter column quantite set not null;

alter table journal_repas
  drop column description,
  drop column kcal,
  drop column proteines_g,
  drop column glucides_g,
  drop column lipides_g,
  drop column source;
