create index idx_taches_a_faire on taches (liste_id, ordre) where fait = false;
create index idx_taches_programme_jour on taches (programme_jour, fait, echeance) where programme_jour = true;
