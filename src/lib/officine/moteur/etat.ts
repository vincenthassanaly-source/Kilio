// État d'une partie à une semaine donnée : tout ce dont le moteur a besoin pour
// jouer la semaine suivante, sérialisable en JSON (stocké tel quel en base).
// Les écritures comptables ne sont pas dans l'état : il garde seulement le solde
// de chaque compte, mis à jour à chaque pièce. Module neutre.

import { repartir, type Centimes } from "../argent";
import type { DateISO } from "../calendrier";
import type { Piece } from "../compta/ecritures";
import type { Pret } from "../scenarios/pret";
import type { OfficineReprise } from "../scenarios/reprise";
import type { ProfilEconomique } from "../scenarios/profil";
import type { Typologie } from "../scenarios/typologies";
import { fournisseursInitiaux, type EtatFournisseur } from "./fournisseurs";
import { construireMarche, type Marche } from "./marche";
import { CONDITIONS_DEFAUT } from "./prix";

/** Réglages du joueur, conservés d'une semaine à l'autre. */
export type Decisions = {
  /** Stock visé en jours de coût d'achat. */
  joursStockCible: number;
  /** Prix de la vente libre par rapport au prix de référence (1 = inchangé). */
  coefficientPrixNonRemboursable: number;
  /** Part des génériques achetée en direct au laboratoire. */
  partDirectGeneriques: number;
  /** Remise négociée sur les génériques (plafonnée par la loi). */
  remiseGeneriques: number;
};

export const LIMITES_DECISIONS = {
  joursStockCible: { min: 15, max: 90 },
  coefficientPrixNonRemboursable: { min: 0.85, max: 1.25 },
  partDirectGeneriques: { min: 0, max: 1 },
  remiseGeneriques: { min: 0, max: 0.4 },
} as const;

/** Valide et fusionne des réglages ; lève sur une valeur hors limites. */
export function validerDecisions(actuelles: Decisions, modifications: Partial<Decisions>): Decisions {
  const resultat = { ...actuelles, ...modifications };
  for (const cle of Object.keys(LIMITES_DECISIONS) as (keyof Decisions)[]) {
    const { min, max } = LIMITES_DECISIONS[cle];
    const valeur = resultat[cle];
    if (typeof valeur !== "number" || !Number.isFinite(valeur) || valeur < min || valeur > max) {
      throw new RangeError(`Réglage « ${cle} » hors limites (${min} à ${max})`);
    }
  }
  return resultat;
}

/** Somme à encaisser ou à décaisser à partir d'une semaine de jeu. */
export type Echeance = { semaine: number; compte: string; montant: Centimes };

/** Marque d'une partie de mission guidée. Le moteur ne la lit pas : il la recopie d'une semaine à l'autre. */
export type MarqueMission = {
  id: string;
  /** Verdict, écrit avec la dernière semaine de la mission ; absent tant qu'elle se joue. */
  issue?: "reussie" | "ratee";
};

export type EtatOfficine = {
  version: 1;
  graine: number;
  typologie: Typologie;
  /** Date de début de la partie (lundi de la semaine 0). */
  dateDebut: DateISO;
  /** Prochaine semaine à jouer (0 = rien joué). */
  semaine: number;
  chiffreAffaires: Centimes;
  profil: ProfilEconomique;
  marche: Marche;
  /** Solde net (débit − crédit) de chaque compte. */
  soldes: Record<string, Centimes>;
  /** Stock de marchandises à sa valeur d'achat. */
  stockCout: Centimes;
  /** Coût d'achat des marchandises vendues, sur les 8 dernières semaines. */
  coutsRecents: Centimes[];
  encaissements: Echeance[];
  decaissements: Echeance[];
  pret: Pret;
  decisions: Decisions;
  /** Laboratoires génériqueurs : relation, remise négociée, engagement. */
  fournisseurs: Record<string, EtatFournisseur>;
  /** Présente seulement dans une partie de mission. */
  mission?: MarqueMission;
};

/** Paiements des complémentaires retardés par un rejet : attendus plus tard que la semaine à jouer, où tombe un paiement normal. */
export function tiersPayantBloque({ encaissements, semaine }: Pick<EtatOfficine, "encaissements" | "semaine">): Centimes {
  return encaissements.filter((e) => e.compte === "4112" && e.semaine > semaine).reduce((s, e) => s + e.montant, 0);
}

/** Reporte une pièce sur les soldes des comptes (modifie `soldes`). */
export function appliquerPiece(soldes: Record<string, Centimes>, piece: Piece): void {
  for (const ligne of piece.lignes) {
    soldes[ligne.compte] = (soldes[ligne.compte] ?? 0) + ligne.debit - ligne.credit;
  }
}

export function creerEtatInitial(officine: OfficineReprise): EtatOfficine {
  const { profil, acquisition, soldesOuverture } = officine;
  const coutHebdomadaire = Math.round((profil.achatsMarchandises * 7) / 365);

  const encaissements: Echeance[] = (["4111", "4112"] as const)
    .filter((compte) => (soldesOuverture[compte] ?? 0) > 0)
    .map((compte) => ({ semaine: 0, compte, montant: soldesOuverture[compte] }));

  // La dette fournisseurs d'ouverture se règle sur les six premières semaines.
  const dette = -(soldesOuverture["401"] ?? 0);
  const decaissements: Echeance[] =
    dette > 0 ? repartir(dette, [1, 1, 1, 1, 1, 1]).map((montant, semaine) => ({ semaine, compte: "401", montant })) : [];

  return {
    version: 1,
    graine: officine.graine,
    typologie: officine.typologie,
    dateDebut: officine.dateOuverture,
    semaine: 0,
    chiffreAffaires: officine.chiffreAffaires,
    profil,
    marche: construireMarche(officine),
    soldes: { ...soldesOuverture },
    stockCout: acquisition.stock,
    coutsRecents: Array.from({ length: 8 }, () => coutHebdomadaire),
    encaissements,
    decaissements,
    pret: officine.pret,
    decisions: {
      joursStockCible: Math.round(acquisition.stock / (profil.achatsMarchandises / 365)),
      coefficientPrixNonRemboursable: 1,
      partDirectGeneriques: CONDITIONS_DEFAUT.partDirectGeneriques,
      remiseGeneriques: CONDITIONS_DEFAUT.remiseGeneriques,
    },
    fournisseurs: fournisseursInitiaux(CONDITIONS_DEFAUT.remiseGeneriques),
  };
}
