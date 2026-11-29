// Impôt sur les sociétés d'une officine exploitée en société (SEL à l'IS) :
// 15 % jusqu'à 42 500 € de bénéfice, 25 % au-delà (régime PME).

import { arrondir, type Centimes } from "../argent";
import type { DateISO } from "../calendrier";
import { IMPOT_SOCIETES } from "./donnees";
import { valeurA } from "./resoudre";

/** Impôt dû pour un résultat fiscal en centimes ; nul si le résultat est négatif ou nul. */
export function impotSurLesSocietes(resultat: Centimes, date: DateISO): Centimes {
  if (!Number.isFinite(resultat)) throw new RangeError("Résultat invalide");
  if (resultat <= 0) return 0;
  const { seuilTauxReduit, tauxReduit, tauxNormal } = valeurA(IMPOT_SOCIETES, date);
  const tranchePme = Math.min(resultat, seuilTauxReduit);
  return arrondir(tranchePme * tauxReduit + (resultat - tranchePme) * tauxNormal);
}
