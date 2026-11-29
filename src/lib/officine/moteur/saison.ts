// Saisonnalité de la demande. Aucune courbe mensuelle chiffrée n'existe en accès
// libre : ces indices sont STYLISÉS (confiance N, décision de cadrage validée) :
// un pic hivernal pour les pathologies aiguës et la médication familiale, un pic
// estival pour la parapharmacie, un pic d'automne pour la vaccination. Chaque
// indice vaut 1 en moyenne sur 52 semaines, donc ne déplace pas le chiffre
// d'affaires annuel. À remplacer par des données GERS/IQVIA si elles deviennent accessibles.

import type { DateISO } from "../calendrier";

export type SegmentSaisonnier = "generiques" | "standard" | "chers" | "otc" | "para" | "prestations";

/** Amplitude de la variation (0,2 = ±20 %) et semaine de l'année du pic. */
const PROFILS: Record<SegmentSaisonnier, { amplitude: number; pic: number }> = {
  generiques: { amplitude: 0.05, pic: 2 },
  standard: { amplitude: 0.05, pic: 2 },
  chers: { amplitude: 0, pic: 0 },
  otc: { amplitude: 0.2, pic: 2 },
  para: { amplitude: 0.18, pic: 28 },
  prestations: { amplitude: 0.6, pic: 45 },
};

/** Semaine de l'année (0 à 52) de la semaine commençant ce lundi, repérée par son jeudi (règle ISO). */
export function semaineDeLAnnee(lundi: DateISO): number {
  const jeudi = new Date(`${lundi}T00:00:00Z`);
  jeudi.setUTCDate(jeudi.getUTCDate() + 3);
  const jourDeLAnnee = Math.floor((jeudi.getTime() - Date.UTC(jeudi.getUTCFullYear(), 0, 1)) / 86400000);
  return Math.floor(jourDeLAnnee / 7);
}

export function indiceSaisonnier(segment: SegmentSaisonnier, lundi: DateISO): number {
  const { amplitude, pic } = PROFILS[segment];
  return 1 + amplitude * Math.cos((2 * Math.PI * (semaineDeLAnnee(lundi) - pic)) / 52);
}
