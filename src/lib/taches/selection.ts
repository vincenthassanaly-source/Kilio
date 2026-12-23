import { estUuid } from "@/lib/uuid";

export const MAX_TACHES_GROUPEES = 200;

/** Ce qui cloche dans une sélection refusée par `idsValides`. */
export function messageSelectionInvalide(ids: string[]): string {
  return new Set(ids).size > MAX_TACHES_GROUPEES
    ? `Pas plus de ${MAX_TACHES_GROUPEES} tâches à la fois. Réduis la sélection.`
    : "Sélection invalide.";
}

export function idsValides(ids: string[]): string[] | null {
  const uniques = [...new Set(ids)];
  if (uniques.length === 0 || uniques.length > MAX_TACHES_GROUPEES) return null;
  return uniques.every(estUuid) ? uniques : null;
}
