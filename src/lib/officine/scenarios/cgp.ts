// Statistiques professionnelles de la pharmacie, CGP Experts Comptables, édition
// 2025 (bilans clos en 2024, 1 853 officines, résultats avant rémunération du
// titulaire) : le référentiel qui paramètre la génération des officines et qui
// servira de point de comparaison (calibrage du moteur, comparaison au secteur).
// Chiffres lus dans docs/officine/recherche-v1.md §2 à §4 ; confiance B.
// Montants en centimes entiers. Module neutre (ni "use server" ni "use client").

import { arrondir, type Centimes } from "../argent";
import type { Confiance, Source } from "../regles/types";

export const SOURCE_CGP: Source = {
  libelle: "CGP Experts Comptables, Statistiques professionnelles de la pharmacie, édition 2025 (bilans clos en 2024, 1 853 officines)",
  url: "https://mapofficine.fr/blog/rentabilite-officines-2024-statistiques-cgp",
};

export const CONFIANCE_CGP: Confiance = "B";

/** K€ → centimes. */
export const keur = (milliers: number): Centimes => arrondir(milliers * 100000);

/** Répartition du chiffre d'affaires HT (officine moyenne : 2 511,1 K€). */
export const COMPOSITION_CA = {
  ventes: 2203.0 / 2511.1,
  honorairesDispensation: (166.2 + 62.2) / 2511.1,
  autresPrestations: 79.7 / 2511.1,
} as const;

type PalierCa = { jusqua: Centimes | null };

/** Marge brute globale en part du CA, selon la tranche de chiffre d'affaires. */
export const TRANCHES_MBG: readonly (PalierCa & { taux: number })[] = [
  { jusqua: keur(1000), taux: 0.2946 },
  { jusqua: keur(1500), taux: 0.2871 },
  { jusqua: keur(2000), taux: 0.2833 },
  { jusqua: keur(2500), taux: 0.2793 },
  { jusqua: keur(4000), taux: 0.2787 },
  { jusqua: null, taux: 0.2861 },
];

/** Loyer en part du CA : 2,18 % sous 1 M€, 1,23 % au-delà de 2,5 M€ (interpolation entre les deux). */
export const LOYER_PART_CA = { caBas: keur(1000), tauxBas: 0.0218, caHaut: keur(2500), tauxHaut: 0.0123 } as const;

/** Charges externes hors loyer : 5,08 % du CA au total dont 1,32 % de loyer. */
export const AUTRES_CHARGES_EXTERNES_PART_CA = 0.0508 - 0.0132;
export const IMPOTS_TAXES_PART_CA = 10.3 / 2511.1;
export const COTISATIONS_EXPLOITANT_PART_CA = 0.017;

export const STOCK_PART_CA = 0.0976;
export const DELAI_CLIENTS_JOURS = 8;
export const DELAI_FOURNISSEURS_JOURS = 39;

/**
 * Moyennes sectorielles CGP 2024 (docs/officine/recherche-v1.md §2, confiance B), en part du chiffre
 * d'affaires sauf mention : points de comparaison de la pédagogie (« au-dessus / proche / en dessous
 * de la moyenne CGP »).
 */
export const REFERENCE_CGP = {
  margeBruteGlobale: 0.283,
  chargesExternes: 0.0508,
  loyer: 0.0132,
  fraisPersonnel: 0.1099,
  ebe: 0.1013,
  stockPartCa: STOCK_PART_CA,
  /** Jours de stock (rotation de 8,33 fois par an). */
  joursDeStock: 44,
  rotationStock: 8.33,
  delaiClientsJours: DELAI_CLIENTS_JOURS,
  delaiFournisseursJours: DELAI_FOURNISSEURS_JOURS,
  /** Valeurs absolues d'une officine moyenne (CA de 2 511,1 K€). */
  chiffreAffaires: keur(2511.1),
  fondsDeRoulement: keur(298.9),
  tresorerie: keur(244.9),
} as const;

/** Apport personnel moyen : 17 % du prix d'achat. */
export const APPORT_PART_PRIX = 0.17;

/** Prix de cession en multiple de l'EBE, selon la taille. */
export const MULTIPLES_EBE: readonly (PalierCa & { multiple: number })[] = [
  { jusqua: keur(1000), multiple: 5.63 },
  { jusqua: keur(2000), multiple: 6.93 },
  { jusqua: keur(3000), multiple: 7.17 },
  { jusqua: null, multiple: 7.24 },
];

/** Marge brute globale par équivalent temps plein (titulaire compris) : 105,6 K€. */
export const MBG_PAR_ETP: Centimes = keur(105.6);

/** EBE moyen par tranche de CA, pour contrôler les profils générés. */
export const EBE_MOYEN_PAR_TRANCHE = [
  { deCa: 0, jusquaCa: keur(1000), ebe: keur(70.2) },
  { deCa: keur(1500), jusquaCa: keur(2000), ebe: keur(165.9) },
  { deCa: keur(2500), jusquaCa: keur(4000), ebe: keur(321.1) },
  { deCa: keur(4000), jusquaCa: null, ebe: keur(542.8) },
] as const;

function palier<T extends PalierCa>(paliers: readonly T[], ca: Centimes): T {
  return paliers.find((p) => p.jusqua === null || ca < p.jusqua) ?? paliers[paliers.length - 1];
}

export function mbgSelonCa(ca: Centimes): number {
  return palier(TRANCHES_MBG, ca).taux;
}

export function multipleEbe(ca: Centimes): number {
  return palier(MULTIPLES_EBE, ca).multiple;
}

export function loyerSelonCa(ca: Centimes): number {
  const { caBas, tauxBas, caHaut, tauxHaut } = LOYER_PART_CA;
  if (ca <= caBas) return tauxBas;
  if (ca >= caHaut) return tauxHaut;
  return tauxBas + ((tauxHaut - tauxBas) * (ca - caBas)) / (caHaut - caBas);
}
