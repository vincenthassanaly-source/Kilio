// Résumé d'une série de semaines jouées d'un coup (« +4 », « +13 ») : ce que le Bord, qui ne montre que la
// dernière semaine, ferait disparaître (alertes et réformes des semaines sautées, évolution des chiffres).
// Pur : lit l'historique déjà chargé. Module neutre (ni "use server" ni "use client").

import type { Centimes } from "./argent";
import type { PointHistorique } from "./dto";

export type EvolutionPeriode = {
  libelle: string;
  /** Valeur de la dernière semaine avant la série (null si la série part du début de la partie). */
  avant: Centimes | null;
  apres: Centimes;
};

export type ResumePeriode = {
  semaines: number;
  /** Cumul du chiffre d'affaires des semaines jouées. */
  chiffreAffaires: Centimes;
  evolutions: EvolutionPeriode[];
  /** Alertes distinctes, à la première semaine où elles apparaissent. */
  alertes: { semaine: number; texte: string }[];
};

/**
 * Résume les semaines `depuis + 1` à `jusqua` (numéros de semaines jouées) à partir de l'historique.
 * Renvoie null s'il y a moins de deux semaines : une seule semaine se lit déjà dans le Bord.
 */
export function resumerPeriode(historique: readonly PointHistorique[], depuis: number, jusqua: number): ResumePeriode | null {
  const jouees = historique.filter((p) => p.semaine > depuis && p.semaine <= jusqua);
  if (jouees.length < 2) return null;
  const avant = historique.find((p) => p.semaine === depuis) ?? null;
  const derniere = jouees[jouees.length - 1];

  const vues = new Set<string>();
  const alertes: ResumePeriode["alertes"] = [];
  for (const point of jouees) {
    for (const texte of point.alertes ?? []) {
      if (vues.has(texte)) continue;
      vues.add(texte);
      alertes.push({ semaine: point.semaine, texte });
    }
  }

  return {
    semaines: jouees.length,
    chiffreAffaires: jouees.reduce((somme, p) => somme + p.chiffreAffaires, 0),
    evolutions: [
      { libelle: "Trésorerie", avant: avant?.tresorerie ?? null, apres: derniere.tresorerie },
      { libelle: "Chiffre d'affaires hebdomadaire", avant: avant?.chiffreAffaires ?? null, apres: derniere.chiffreAffaires },
      { libelle: "Marge brute globale hebdomadaire", avant: avant?.margeBruteGlobale ?? null, apres: derniere.margeBruteGlobale },
    ],
    alertes,
  };
}
