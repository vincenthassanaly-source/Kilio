-- Module Pharmacie remplacé par Mémo : suppression définitive, sans sauvegarde.
drop function public.pharma_rechercher(text);
drop table
  public.pharma_cartes,
  public.pharma_chapitres,
  public.pharma_he_huiles,
  public.pharma_historique,
  public.pharma_matieres,
  public.pharma_notions,
  public.pharma_ref_classes,
  public.pharma_ref_ligne_items,
  public.pharma_ref_lignes,
  public.pharma_ref_molecules,
  public.pharma_ref_pathologies,
  public.pharma_ref_specialites;
