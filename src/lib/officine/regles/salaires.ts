// Salaires minimums de la convention collective de la pharmacie d'officine
// (IDCC 1996) : coefficient × valeur du point, converti en mensuel à temps plein.

import { arrondir, type Centimes } from "../argent";
import type { DateISO } from "../calendrier";
import { POINT_CONVENTIONNEL } from "./donnees";
import { valeurA } from "./resoudre";

/** 35 heures hebdomadaires lissées sur le mois. */
export const HEURES_MENSUELLES_TEMPS_PLEIN = 151.67;

/** Coefficients de repère (grille de départ, minimums conventionnels). */
export const COEFFICIENTS_REFERENCE = {
  preparateurDebutant: 250,
  adjointDebutant: 470,
  adjointApresUnAn: 500,
} as const;

/** Valeur du point en euros à `date`. */
export function valeurDuPoint(date: DateISO): number {
  return valeurA(POINT_CONVENTIONNEL, date);
}

/**
 * Salaire brut mensuel minimum à temps plein, en centimes :
 * coefficient × point (€/h × 100) × 151,67 h. C'est un minimum : la pharmacie
 * peut payer davantage.
 */
export function salaireMinimumMensuel(coefficient: number, date: DateISO): Centimes {
  if (!Number.isFinite(coefficient) || coefficient <= 0) throw new RangeError("Coefficient invalide");
  return arrondir(coefficient * valeurDuPoint(date) * HEURES_MENSUELLES_TEMPS_PLEIN);
}
