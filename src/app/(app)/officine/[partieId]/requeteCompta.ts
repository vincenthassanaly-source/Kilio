import { lireComptabilite } from "@/app/actions/officine";
import { fail } from "@/lib/actions/result";
import { PIECES_JOURNAL } from "@/lib/officine/compta/presentation";
import { lireResultat } from "@/lib/films/lire";
import { isNetworkError } from "@/lib/network";
import { OPTIONS_LECTURE } from "@/lib/officine/optionsLecture";
import { queryKeys } from "@/lib/query/keys";

/**
 * Requête des états comptables d'une partie, commune aux Livres et aux explications (qui y lisent l'EBE) : même clé, donc un
 * seul chargement du grand livre pour la semaine affichée, au lieu d'un par endroit. `annee` absente : exercice en cours.
 */
export function requeteCompta(partieId: string, semaine: number, annee?: number, piecesJournal = PIECES_JOURNAL) {
  return {
    ...OPTIONS_LECTURE,
    queryKey: [...queryKeys.officineCompta(partieId), semaine, annee ?? "courant", piecesJournal] as const,
    // Une erreur levée (réseau, réponse inattendue) devient un message français : seuls ceux de `fail()` s'affichent.
    queryFn: () =>
      lireResultat(
        lireComptabilite(partieId, annee, piecesJournal).catch((e: unknown) =>
          fail(isNetworkError(e) ? "Pas de connexion : la comptabilité n'a pas pu être chargée." : "Impossible de charger la comptabilité. Réessaie."),
        ),
      ),
  };
}
