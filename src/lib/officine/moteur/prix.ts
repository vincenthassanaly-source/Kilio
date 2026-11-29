// Prix et marges d'une boîte remboursable, à partir de son prix fabricant HT
// (PFHT) : prix de vente HT = PFHT + marge grossiste + marge officine (barème
// dégressif). L'officine ne paie pas la marge du grossiste quand elle achète
// en direct au laboratoire : elle la garde. Sa marge par boîte vaut donc
//   marge officine (barème) + remise commerciale × PFHT + (achat direct) marge grossiste.
// Valeurs en centimes fractionnaires : l'arrondi se fait sur les totaux.

import type { DateISO } from "../calendrier";
import { PLAFONDS_REMISES } from "../regles/donnees";
import { margeGrossisteExacte, margeOfficineExacte } from "../regles/marge";
import { valeurA } from "../regles/resoudre";

export type SegmentRemboursable = "generiques" | "standard" | "chers";

export type Conditions = {
  /** Remise sur les génériques, en part du PFHT (plafond légal : 40 %). */
  remiseGeneriques: number;
  /** Remise sur les autres remboursables (plafond légal : 2,5 %). */
  remiseAutres: number;
  /** Part des génériques achetée en direct au laboratoire (0 à 1). */
  partDirectGeneriques: number;
};

/** Remise moyenne négociée de 25 à 30 % sur les génériques (confiance C) ; 1 % sur le reste (hypothèse N). */
export const CONDITIONS_DEFAUT: Conditions = { remiseGeneriques: 0.28, remiseAutres: 0.01, partDirectGeneriques: 0.5 };

/** Ramène les conditions dans les plafonds légaux en vigueur à `date`. */
export function conditionsEffectives(conditions: Conditions, date: DateISO): Conditions {
  return {
    remiseGeneriques: Math.min(Math.max(conditions.remiseGeneriques, 0), valeurA(PLAFONDS_REMISES.generique, date)),
    remiseAutres: Math.min(Math.max(conditions.remiseAutres, 0), valeurA(PLAFONDS_REMISES.autre_remboursable, date)),
    partDirectGeneriques: Math.min(Math.max(conditions.partDirectGeneriques, 0), 1),
  };
}

/** Prix de vente HT d'une boîte hors honoraire : PFHT + marge grossiste + marge officine. */
export function prixVenteHt(pfht: number, date: DateISO): number {
  return pfht + margeGrossisteExacte(pfht, date) + margeOfficineExacte(pfht, date);
}

/** Inverse de `prixVenteHt` (strictement croissant) par dichotomie. */
export function pfhtDepuisPrixVenteHt(prixHt: number, date: DateISO): number {
  let bas = 0;
  let haut = Math.max(prixHt, 1);
  for (let i = 0; i < 80; i++) {
    const milieu = (bas + haut) / 2;
    if (prixVenteHt(milieu, date) < prixHt) bas = milieu;
    else haut = milieu;
  }
  return (bas + haut) / 2;
}

/** Remise commerciale obtenue sur une boîte (centimes fractionnaires). */
export function remiseBoite(segment: SegmentRemboursable, pfht: number, date: DateISO, conditions: Conditions): number {
  const effectives = conditionsEffectives(conditions, date);
  return (segment === "generiques" ? effectives.remiseGeneriques : effectives.remiseAutres) * pfht;
}

/** Marge brute de l'officine sur une boîte (hors honoraire de dispensation). */
export function margeBoite(segment: SegmentRemboursable, pfht: number, date: DateISO, conditions: Conditions): number {
  const effectives = conditionsEffectives(conditions, date);
  const margeGrossisteGardee = segment === "generiques" ? effectives.partDirectGeneriques * margeGrossisteExacte(pfht, date) : 0;
  return margeOfficineExacte(pfht, date) + remiseBoite(segment, pfht, date, conditions) + margeGrossisteGardee;
}

/** Coût d'achat net d'une boîte pour l'officine. */
export function coutBoite(segment: SegmentRemboursable, pfht: number, date: DateISO, conditions: Conditions): number {
  return prixVenteHt(pfht, date) - margeBoite(segment, pfht, date, conditions);
}
