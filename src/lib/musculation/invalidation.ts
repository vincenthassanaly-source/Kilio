import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";

/**
 * À appeler dès qu'une séance est enregistrée, corrigée ou supprimée : elle
 * compte dans l'historique et les statistiques, mais aussi dans la semaine
 * d'Aujourd'hui et dans la cible kcal du jour (jour d'entraînement).
 */
export function invaliderSeances(queryClient: QueryClient): void {
  for (const queryKey of [
    ["musculation-historique"],
    ["musculation-resume"],
    ["musculation-stats-exercice"],
    queryKeys.musculationExercicesPratiques,
    queryKeys.seances,
    ["resume-nutrition"],
  ]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}
