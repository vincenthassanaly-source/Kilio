// Formes de données échangées entre les actions serveur et les écrans du module
// Officine. Module neutre (ni "use server" ni "use client").

import type { Centimes } from "./argent";
import type { Bilan, CompteDeResultat, LigneBalance, RatiosSurCa } from "./compta/etats";
import type { Exercice } from "./compta/exercices";
import type { PieceJournal } from "./compta/presentation";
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
  /** Alertes et réformes de cette semaine (déjà dans le rapport) : de quoi résumer une série de semaines jouées d'un coup. */
  alertes?: string[];
};

export type PartieDetail = {
  partie: PartieResume;
  etat: EtatOfficine;
  dernierRapport: RapportSemaine | null;
  /** Les 52 dernières semaines jouées, de la plus ancienne à la plus récente. */
  historique: PointHistorique[];
};

export type ComptabiliteDto = {
  /** Exercices (années civiles) de la partie, du plus ancien au plus récent. */
  exercices: Exercice[];
  /** Exercice affiché : le compte de résultat est le sien ; le bilan, la balance et le journal sont arrêtés à sa fin. */
  exercice: Exercice;
  compteDeResultat: CompteDeResultat;
  ratios: RatiosSurCa;
  bilan: Bilan;
  balance: LigneBalance[];
  /** Dernières pièces du journal, entières, de la plus récente à la plus ancienne. */
  journal: PieceJournal[];
  /** Nombre total de pièces jusqu'à la fin de l'exercice : le journal affiché en est la fin. */
  journalPiecesTotal: number;
  tresorerie: Centimes;
};
