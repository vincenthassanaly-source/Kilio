// Chaîne de prix d'une boîte remboursable : marge de l'officine (barème
// dégressif lissé), marge du grossiste, honoraires, TVA.
// Les arrondis intermédiaires sont provisoires : ils seront confirmés au
// jalon 1 en comparant les prix recalculés aux prix publics de la BDPM.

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

/** Marge du grossiste-répartiteur ; `null` tant que le barème en vigueur n'est pas documenté. */
export function margeGrossiste(pfht: Centimes, date: DateISO): Centimes | null {
  verifierPfht(pfht);
  const bareme = valeurA(MARGE_GROSSISTE, date);
  if (bareme === null) return null;
  return Math.min(Math.max(appliquerTaux(pfht, bareme.taux), bareme.margeMin), bareme.margeMax);
}

export function honoraireHt(code: CodeHonoraire, date: DateISO): Centimes {
  return valeurA(HONORAIRES_HT[code], date);
}

/** Honoraire TTC (TVA 2,1 %), tel que publié par ameli. */
export function honoraireTtc(code: CodeHonoraire, date: DateISO): Centimes {
  const ht = honoraireHt(code, date);
  return ht + appliquerTaux(ht, valeurA(TAUX_TVA.honoraires, date));
}

export function tauxTva(categorie: CategorieTva, date: DateISO): number {
  return valeurA(TAUX_TVA[categorie], date);
}

export type EntreePrixPublic = {
  pfht: Centimes;
  /** Honoraire de dispensation par boîte, HT (à lire dans la BDPM : montant non confirmé par ameli). */
  honoraireBoite: Centimes;
  categorieTva: CategorieTva;
  date: DateISO;
};

/**
 * Prix public TTC théorique : (PFHT + marge grossiste + marge officine + honoraire) × (1 + TVA).
 * `null` si le barème grossiste n'est pas documenté à cette date.
 */
export function prixPublicTtc({ pfht, honoraireBoite, categorieTva, date }: EntreePrixPublic): Centimes | null {
  const grossiste = margeGrossiste(pfht, date);
  if (grossiste === null) return null;
  const hors_taxe = pfht + grossiste + margeOfficine(pfht, date) + honoraireBoite;
  return hors_taxe + appliquerTaux(hors_taxe, tauxTva(categorieTva, date));
}
