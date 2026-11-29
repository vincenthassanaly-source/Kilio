// Formes de données échangées entre les actions serveur et les écrans du module
// Officine. Module neutre (ni "use server" ni "use client").

import type { Centimes } from "./argent";
import type { Bilan, CompteDeResultat, LigneBalance, RatiosSurCa } from "./compta/etats";
import type { EtatOfficine } from "./moteur/etat";
import type { RapportSemaine } from "./moteur/semaine";
import type { Typologie } from "./scenarios/typologies";

export type PartieResume = {
  id: string;
  nom: string;
  typologie: Typologie;
  /** Nombre de semaines jouées. */
  semaine: number;
  dateDebut: string;
  /** Lundi de la prochaine semaine à jouer. */
  dateJeu: string;
  /** Partie dont celle-ci est un fork. */
  parentId: string | null;
  majLe: string;
};

export type PointHistorique = {
  semaine: number;
  debut: string;
  chiffreAffaires: Centimes;
  margeBruteGlobale: Centimes;
  tresorerie: Centimes;
};

export type PartieDetail = {
  partie: PartieResume;
  etat: EtatOfficine;
  dernierRapport: RapportSemaine | null;
  /** Les 52 dernières semaines jouées, de la plus ancienne à la plus récente. */
  historique: PointHistorique[];
};

export type LigneJournal = {
  date: string;
  piece: string;
  libelle: string;
  compte: string;
  debit: Centimes;
  credit: Centimes;
};

export type ComptabiliteDto = {
  compteDeResultat: CompteDeResultat;
  ratios: RatiosSurCa;
  bilan: Bilan;
  balance: LigneBalance[];
  /** Dernières lignes du journal, de la plus ancienne à la plus récente. */
  journal: LigneJournal[];
  tresorerie: Centimes;
};
