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
    titre: "Baisse du plancher de marge des grossistes-répartiteurs",
    resume:
      "Le plancher de marge de la vente en gros des médicaments remboursables passe de 0,30 € à 0,22 € par boîte (taux de 6,93 % et " +
      "plafond de 32,50 € inchangés). Les 8 centimes perdus par boîte touchent les médicaments à bas prix, en particulier les " +
      "génériques et le paracétamol que les pharmaciens achètent directement au laboratoire : pour eux, la baisse du prix public " +
      "est supportée à 100 % par l'officine. La FSPF chiffre le manque à gagner à plus de 100 M€ pour le réseau (environ 70 M€ " +
      "pour les génériques et 37 M€ pour le paracétamol).",
    source: {
      libelle: "Arrêté du 3 août 2026, JO du 11 août 2026 ; chiffrage FSPF (Le Pharmacien de France, 11 septembre 2026)",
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
