"use client";

import { supprimerMesure } from "@/app/actions/sante";
import { masquerElement, reafficherElement } from "@/lib/actions/elementsMasques";
import { ok, type ActionResult } from "@/lib/actions/result";
import { runAction } from "@/lib/actions/runAction";

// Un relevé est identifié par sa date, et une date se ressaisit : contrairement
// aux autres suppressions différées, l'identifiant est donc réutilisé. Sans ce
// registre, un relevé ressaisi pendant le délai d'annulation serait effacé par
// la suppression en attente, et resterait masqué ensuite.

type Suppression = { annuler?: () => void; enVol?: Promise<unknown> };

const enAttente = new Map<string, Suppression>();

/** Appel serveur d'une suppression différée, mémorisé tant qu'il n'a pas répondu. */
export function supprimerReleve(date: string): Promise<ActionResult> {
  const appel = supprimerMesure(date);
  enAttente.set(date, { enVol: appel });
  const oublier = () => {
    if (enAttente.get(date)?.enVol === appel) enAttente.delete(date);
  };
  appel.then(oublier, oublier);
  return appel;
}

export function noterSuppressionReleve(date: string, annuler: () => void) {
  enAttente.set(date, { annuler });
}

/** La personne a touché « Annuler », ou la suppression a échoué. */
export function oublierSuppressionReleve(date: string) {
  enAttente.delete(date);
}

/**
 * À appeler avant d'enregistrer un relevé : si l'ancien relevé de cette date
 * attend encore d'être supprimé, il l'est maintenant (l'enregistrement complète
 * la ligne existante : sans ça, l'autre mesure supprimée reviendrait).
 */
export async function solderSuppressionReleve(date: string): Promise<ActionResult> {
  const suppression = enAttente.get(date);
  if (!suppression) return ok();
  if (suppression.enVol) {
    await suppression.enVol.catch(() => undefined);
    return ok();
  }
  enAttente.delete(date);
  suppression.annuler?.();
  // `annuler` réaffiche la ligne : elle reste cachée jusqu'au nouveau relevé.
  masquerElement("mesure", date);
  const resultat = await runAction(() => supprimerMesure(date), { silencieux: true });
  if (!resultat.ok) reafficherElement("mesure", date);
  return resultat;
}
