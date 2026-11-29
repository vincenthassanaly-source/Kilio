-- Wishlist : étiquettes libres (plusieurs par article) et destinataire d'un
-- cadeau. Les étiquettes sont du texte libre (« Maison », « Cadeaux ») : la
-- liste proposée et les filtres se déduisent des articles existants, sans table
-- à gérer. `pour` (une seule personne) n'a de sens que pour un article portant
-- l'étiquette « Cadeaux » : la règle est tenue par l'application, qui efface
-- le destinataire quand l'étiquette est retirée.

begin;

alter table wishlist_items
  add column etiquettes text[] not null default '{}',
  add column pour text check (pour is null or length(btrim(pour)) > 0);

commit;
