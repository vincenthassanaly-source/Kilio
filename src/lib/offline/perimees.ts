"use client";

import { idsActionsPerimees } from "./flush-policy";

/**
 * À appeler juste après une écriture DIRECTE réussie (en ligne), quand la même
 * action peut aussi passer par la file hors ligne : retire de la file les
 * intentions plus anciennes sur la même cible.
 *
 * Sans cela : connexion faible, « coché » part en file, l'utilisateur décoche
 * et cette fois l'appel direct passe ; quelques secondes plus tard la file
 * rejoue l'ancienne coche et l'article se recoche tout seul.
 *
 * Fichier à part de `queue.ts` pour ne pas faire dépendre les composants d'un
 * export de plus de la file. Ne lève jamais et ne bloque rien : l'écriture a
 * déjà réussi, un échec ici ne doit pas la faire passer pour ratée.
 */
export async function oublierActionsPerimees(module: string, actionName: string, payload: unknown[]): Promise<void> {
  try {
    const { db } = await import("./db");
    await db.transaction("rw", db.pending_actions, async () => {
      const perimees = idsActionsPerimees(await db.pending_actions.toArray(), {
        module,
        action_name: actionName,
        payload,
      });
      if (perimees.length > 0) await db.pending_actions.bulkDelete(perimees);
    });
  } catch {
    // Base locale indisponible : il n'y a alors pas de file non plus.
  }
}
