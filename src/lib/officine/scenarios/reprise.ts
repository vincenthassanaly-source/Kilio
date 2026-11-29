// Génération d'une officine à reprendre : l'état de départ d'une partie. Le
// chiffre d'affaires est tiré autour de la moyenne du type d'officine (graine
// de la partie), le profil économique suit les ratios CGP, le fonds est valorisé
// en multiple de l'EBE (selon la taille), l'apport vaut 17 % du prix et le prêt
// finance le reste. Le bilan d'ouverture est équilibré par construction.
//
// Hypothèses de modélisation (confiance N, à valider) : matériel à 5 % du CA,
// trésorerie initiale à 2 % du CA, TVA moyenne de 3 % pour les créances et les
// dettes, 75 % des créances de tiers payant sur l'assurance maladie obligatoire.
// Conditions du prêt (confiance C) : 4 % sur 12 ans, apport sur frais non modélisés
// (frais et droits d'acquisition non trouvés en libre accès).

import { arrondir, type Centimes } from "../argent";
import { flux } from "../alea";
import type { DateISO } from "../calendrier";
import { ecritureOuverture, type Piece } from "../compta/ecritures";
import {
  APPORT_PART_PRIX,
  DELAI_CLIENTS_JOURS,
  DELAI_FOURNISSEURS_JOURS,
  MBG_PAR_ETP,
  STOCK_PART_CA,
  keur,
  multipleEbe,
} from "./cgp";
import { creerPret, type Pret } from "./pret";
import { profilEconomique, type ProfilEconomique } from "./profil";
import { TYPOLOGIES, type Typologie } from "./typologies";

export const CONDITIONS_PRET = { tauxAnnuel: 0.04, dureeMois: 144 } as const;
const PART_MATERIEL_CA = 0.05;
const TRESORERIE_INITIALE_PART_CA = 0.02;
const TVA_MOYENNE = 0.03;
const PART_AMO_CREANCES = 0.75;
const VARIATION_CA = 0.12;
export const CA_MINIMUM = keur(500);
export const CA_MAXIMUM = keur(8000);

export type Acquisition = {
  prixFonds: Centimes;
  materiel: Centimes;
  stock: Centimes;
  creancesTiersPayant: Centimes;
  tresorerieInitiale: Centimes;
  fournisseurs: Centimes;
  apport: Centimes;
};

export type OfficineReprise = {
  typologie: Typologie;
  graine: number;
  dateOuverture: DateISO;
  chiffreAffaires: Centimes;
  profil: ProfilEconomique;
  /** Salariés en équivalents temps plein (titulaire exclu), par demi-poste. */
  effectifEtp: number;
  acquisition: Acquisition;
  pret: Pret;
  /** Soldes du bilan d'ouverture par compte : débit positif, crédit négatif ; somme nulle. */
  soldesOuverture: Record<string, Centimes>;
};

/**
 * Génère l'officine d'une partie. `chiffreAffaires` fixe la taille (centimes HT annuels) ;
 * sans lui, elle est tirée à ±12 % autour de la moyenne du type, arrondie au millier d'euros.
 */
export function genererOfficine(entree: {
  typologie: Typologie;
  graine: number;
  dateOuverture: DateISO;
  chiffreAffaires?: Centimes;
}): OfficineReprise {
  const { typologie, graine, dateOuverture } = entree;
  const type = TYPOLOGIES[typologie];

  const tire = type.caMoyen * (1 - VARIATION_CA + 2 * VARIATION_CA * flux(graine, "reprise", "ca").suivant());
  const ca = entree.chiffreAffaires ?? Math.round(tire / keur(1)) * keur(1);
  if (!Number.isSafeInteger(ca) || ca < CA_MINIMUM || ca > CA_MAXIMUM) {
    throw new RangeError("Le chiffre d'affaires doit être compris entre 500 K€ et 8 M€");
  }

  const profil = profilEconomique(typologie, ca);
  if (profil.ebe <= 0) throw new RangeError("Une officine sans excédent brut d'exploitation ne peut pas être reprise");

  const prixFonds = arrondir(profil.ebe * multipleEbe(ca));
  const materiel = arrondir(ca * PART_MATERIEL_CA);
  const stock = arrondir(ca * STOCK_PART_CA);
  const creancesTiersPayant = arrondir((ca * (1 + TVA_MOYENNE) * DELAI_CLIENTS_JOURS) / 365);
  const tresorerieInitiale = arrondir(ca * TRESORERIE_INITIALE_PART_CA);
  const fournisseurs = arrondir((profil.achatsMarchandises * (1 + TVA_MOYENNE) * DELAI_FOURNISSEURS_JOURS) / 365);
  const apport = arrondir(prixFonds * APPORT_PART_PRIX);

  const totalActif = prixFonds + materiel + stock + creancesTiersPayant + tresorerieInitiale;
  const capitalEmprunte = totalActif - fournisseurs - apport;
  if (capitalEmprunte <= 0) throw new RangeError("Le plan de financement n'a pas besoin d'emprunt : paramètres incohérents");

  const pret = creerPret({ capital: capitalEmprunte, ...CONDITIONS_PRET, dateDebut: dateOuverture });
  const creancesAmo = arrondir(creancesTiersPayant * PART_AMO_CREANCES);

  const soldesOuverture: Record<string, Centimes> = {
    "207": prixFonds,
    "215": materiel,
    "37": stock,
    "4111": creancesAmo,
    "4112": creancesTiersPayant - creancesAmo,
    "512": tresorerieInitiale,
    "401": -fournisseurs,
    "101": -apport,
    "164": -capitalEmprunte,
  };

  const effectifEtp = Math.max(1, Math.round((profil.margeBruteGlobale / MBG_PAR_ETP - 1) * 2) / 2);

  return {
    typologie,
    graine,
    dateOuverture,
    chiffreAffaires: ca,
    profil,
    effectifEtp,
    acquisition: { prixFonds, materiel, stock, creancesTiersPayant, tresorerieInitiale, fournisseurs, apport },
    pret,
    soldesOuverture,
  };
}

/** Pièce comptable du bilan d'ouverture de l'officine reprise. */
export function pieceOuvertureReprise(officine: OfficineReprise, id = "AN-1"): Piece {
  return ecritureOuverture({ id, date: officine.dateOuverture, soldes: officine.soldesOuverture });
}
