// Réformes datées qui s'activent pendant une partie. Les règles du moteur sont
// figées à la date de collecte ; seules ces réformes, connues à l'avance, les
// font évoluer. Chaque réforme est journalisée dans le rapport de la semaine
// où elle tombe (valeur pédagogique : « que change-t-elle pour mon officine ? »).

import type { DateISO } from "../calendrier";
import { joursDeLaSemaine } from "../calendrier";
import type { Confiance, Source } from "./types";

export type Reforme = {
  id: string;
  date: DateISO;
  titre: string;
  resume: string;
  source: Source;
  confiance: Confiance;
};

export const REFORMES: readonly Reforme[] = [
  {
    id: "marge-grossiste-2027",
    date: "2027-01-20",
    titre: "Nouvelle marge des grossistes-répartiteurs",
    resume:
      "Le barème de marge de la vente en gros passe à 6,93 % du prix fabricant HT (minimum 0,22 €, plafond 32,50 € par boîte, " +
      "plafond atteint à 468,97 €). Les grossistes redistribuent une partie de leur marge en remises : l'impact estimé pour les " +
      "officines est d'environ 100 M€ au total.",
    source: {
      libelle: "Arrêté du 3 août 2026, JO du 11 août 2026",
      reference: "JORFTEXT000054658822",
      url: "https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000054658822",
    },
    confiance: "B",
  },
];

/** Réformes dont la date tombe entre `du` et `au`, bornes incluses. */
export function reformesEntre(du: DateISO, au: DateISO): Reforme[] {
  return REFORMES.filter((r) => r.date >= du && r.date <= au);
}

/** Réformes de la semaine commençant ce lundi. */
export function reformesDeLaSemaine(lundi: DateISO): Reforme[] {
  const jours = joursDeLaSemaine(lundi);
  return reformesEntre(jours[0], jours[6]);
}
