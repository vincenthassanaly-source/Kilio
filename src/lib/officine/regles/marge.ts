// Chaîne de prix d'une boîte remboursable : marge de l'officine (barème
// dégressif lissé), marge du grossiste, TVA, honoraire de dispensation.
//
// Validation sur données réelles (BDPM, novembre 2026, 13 652 présentations
// remboursables) : la BDPM publie un « prix du médicament » TTC (hors honoraire)
// et un prix public = prix du médicament + honoraire TTC. Ce modèle, appliqué
// sans arrondi intermédiaire, retrouve 95,4 % des prix à l'identique et 100 %
// à ±1 centime. L'écart d'un centime vient de la convention d'arrondi du
// régulateur, non documentée : la tolérance est de 1 centime.

import { appliquerTaux, arrondir, type Centimes } from "../argent";
import type { DateISO } from "../calendrier";
import {
  BAREME_MARGE_OFFICINE,
  HONORAIRES_HT,
  MARGE_GROSSISTE,
  TAUX_TVA,
  type CategorieTva,
  type CodeHonoraire,
} from "./donnees";
import { valeurA } from "./resoudre";

function verifierPfht(pfht: Centimes): void {
  if (!Number.isFinite(pfht) || pfht < 0) throw new RangeError("Prix fabricant HT invalide");
}

/** Marge de l'officine en centimes fractionnaires, avant arrondi : somme des tranches du barème. */
export function margeOfficineExacte(pfht: Centimes, date: DateISO): number {
  verifierPfht(pfht);
  let marge = 0;
  for (const tranche of valeurA(BAREME_MARGE_OFFICINE, date)) {
    const haut = tranche.jusqua ?? Number.POSITIVE_INFINITY;
    marge += Math.max(0, Math.min(pfht, haut) - tranche.de) * tranche.taux;
  }
  return marge;
}

/** Marge réglementée de l'officine sur une boîte remboursable, arrondie au centime. */
export function margeOfficine(pfht: Centimes, date: DateISO): Centimes {
  return arrondir(margeOfficineExacte(pfht, date));
}

/** Marge du grossiste-répartiteur en centimes fractionnaires : taux sur le PFHT, avec plancher et plafond par boîte. */
export function margeGrossisteExacte(pfht: Centimes, date: DateISO): number {
  verifierPfht(pfht);
  const { taux, margeMin, margeMax } = valeurA(MARGE_GROSSISTE, date);
  return Math.min(Math.max(pfht * taux, margeMin), margeMax);
}

export function margeGrossiste(pfht: Centimes, date: DateISO): Centimes {
  return arrondir(margeGrossisteExacte(pfht, date));
}

export function honoraireHt(code: CodeHonoraire, date: DateISO): Centimes {
  return valeurA(HONORAIRES_HT[code], date);
}

/** Honoraire TTC (TVA 2,1 %), tel que publié par ameli et la BDPM. */
export function honoraireTtc(code: CodeHonoraire, date: DateISO): Centimes {
  const ht = honoraireHt(code, date);
  return ht + appliquerTaux(ht, valeurA(TAUX_TVA.honoraires, date));
}

export function tauxTva(categorie: CategorieTva, date: DateISO): number {
  return valeurA(TAUX_TVA[categorie], date);
}

export type EntreePrix = {
  pfht: Centimes;
  categorieTva: CategorieTva;
  date: DateISO;
};

/** « Prix du médicament » TTC de la BDPM (honoraire de dispensation exclu) : (PFHT + marge grossiste + marge officine) × (1 + TVA). */
export function prixMedicamentTtc({ pfht, categorieTva, date }: EntreePrix): Centimes {
  const horsTaxe = pfht + margeGrossisteExacte(pfht, date) + margeOfficineExacte(pfht, date);
  return arrondir(horsTaxe * (1 + tauxTva(categorieTva, date)));
}

/** Prix public TTC : prix du médicament + honoraire de dispensation (par boîte par défaut). */
export function prixPublicTtc(entree: EntreePrix & { honoraire?: CodeHonoraire }): Centimes {
  return prixMedicamentTtc(entree) + honoraireTtc(entree.honoraire ?? "HB", entree.date);
}

/**
 * Remonte du « prix du médicament » TTC de la BDPM au prix fabricant HT (que la
 * BDPM ne publie pas) : le plus petit PFHT, en centimes, dont le prix calculé
 * atteint la cible. `ecart` = prix calculé − cible : 0 ou 1 pour un prix réel
 * (tolérance d'arrondi), davantage signale une règle qui ne s'applique pas.
 */
export function pfhtDepuisPrixMedicament(
  prixTtc: Centimes,
  categorieTva: CategorieTva,
  date: DateISO,
): { pfht: Centimes; ecart: number } {
  if (!Number.isSafeInteger(prixTtc) || prixTtc < 0) throw new RangeError("Prix invalide");
  const calcule = (pfht: Centimes) => prixMedicamentTtc({ pfht, categorieTva, date });
  // Le prix calculé croît strictement (pente > 1) et dépasse toujours le PFHT : la cible est atteinte avant `prixTtc`.
  let bas = 0;
  let haut = prixTtc;
  while (bas < haut) {
    const milieu = Math.floor((bas + haut) / 2);
    if (calcule(milieu) >= prixTtc) haut = milieu;
    else bas = milieu + 1;
  }
  return { pfht: bas, ecart: calcule(bas) - prixTtc };
}
