// Profil économique annuel d'une officine : compte de résultat « de référence »
// d'une officine d'un type et d'une taille donnés, construit à partir des ratios
// CGP. Il sert à ancrer la génération (loyer, masse salariale, valorisation du
// fonds) et de cible de calibrage du moteur hebdomadaire (jalon 4).

import { arrondir, type Centimes } from "../argent";
import {
  AUTRES_CHARGES_EXTERNES_PART_CA,
  COMPOSITION_CA,
  COTISATIONS_EXPLOITANT_PART_CA,
  IMPOTS_TAXES_PART_CA,
  loyerSelonCa,
  mbgSelonCa,
} from "./cgp";
import { TYPOLOGIES, type Typologie } from "./typologies";

export type ProfilEconomique = {
  chiffreAffaires: Centimes;
  ventes: Centimes;
  honorairesDispensation: Centimes;
  autresPrestations: Centimes;
  margeCommerciale: Centimes;
  margeBruteGlobale: Centimes;
  /** Coût d'achat des marchandises vendues : ventes − marge commerciale. */
  achatsMarchandises: Centimes;
  chargesExternes: Centimes;
  loyer: Centimes;
  impotsTaxes: Centimes;
  fraisPersonnel: Centimes;
  cotisationsExploitant: Centimes;
  /** Avant rémunération du titulaire, comme les statistiques CGP. */
  ebe: Centimes;
};

/**
 * Profil annuel pour un chiffre d'affaires HT donné (centimes). La marge brute globale suit la
 * tranche de CA (CGP), la répartition ventes / honoraires / prestations est celle de l'officine
 * moyenne, la marge commerciale est le solde ; le loyer suit la taille puis le type d'officine.
 */
export function profilEconomique(typologie: Typologie, chiffreAffaires: Centimes): ProfilEconomique {
  if (!Number.isSafeInteger(chiffreAffaires) || chiffreAffaires <= 0) throw new RangeError("Chiffre d'affaires invalide");
  const type = TYPOLOGIES[typologie];
  const ca = chiffreAffaires;

  const ventes = arrondir(ca * COMPOSITION_CA.ventes);
  const honorairesDispensation = arrondir(ca * COMPOSITION_CA.honorairesDispensation);
  const autresPrestations = ca - ventes - honorairesDispensation;

  const margeBruteGlobale = arrondir(ca * mbgSelonCa(ca));
  const margeCommerciale = margeBruteGlobale - honorairesDispensation - autresPrestations;
  const achatsMarchandises = ventes - margeCommerciale;

  const loyer = arrondir(ca * loyerSelonCa(ca) * type.multiplicateurLoyer);
  const chargesExternes = loyer + arrondir(ca * AUTRES_CHARGES_EXTERNES_PART_CA);
  const impotsTaxes = arrondir(ca * IMPOTS_TAXES_PART_CA);
  const fraisPersonnel = arrondir(ca * type.fraisPersonnel);
  const cotisationsExploitant = arrondir(ca * COTISATIONS_EXPLOITANT_PART_CA);
  const ebe = margeBruteGlobale - chargesExternes - impotsTaxes - fraisPersonnel - cotisationsExploitant;

  return {
    chiffreAffaires: ca,
    ventes,
    honorairesDispensation,
    autresPrestations,
    margeCommerciale,
    margeBruteGlobale,
    achatsMarchandises,
    chargesExternes,
    loyer,
    impotsTaxes,
    fraisPersonnel,
    cotisationsExploitant,
    ebe,
  };
}
