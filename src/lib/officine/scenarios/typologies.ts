// Les quatre types d'officines jouables. Chiffres par zone issus des statistiques
// CGP 2024 (CA moyen, part des officines, frais de personnel) ; le loyer n'est pas
// publié par zone : le multiplicateur de loyer est une hypothèse de modélisation
// (confiance N) qui traduit l'écart qualitatif relevé par CGP (loyers plus élevés
// en centre-ville et en centre commercial, plus faibles en zone rurale).

import type { Centimes } from "../argent";
import { keur } from "./cgp";

export type Typologie = "urbain" | "rural" | "petite_ville" | "centre_commercial";

export type ParametresTypologie = {
  id: Typologie;
  libelle: string;
  /** Zone CGP correspondante. */
  zoneCgp: string;
  /** Chiffre d'affaires HT annuel moyen de la zone (CGP 2024). */
  caMoyen: Centimes;
  /** Part des officines de l'échantillon CGP. */
  partOfficines: number;
  /** Frais de personnel en part du CA (CGP 2024). */
  fraisPersonnel: number;
  /** Hypothèse N : loyer relatif à celui d'une officine de même taille. */
  multiplicateurLoyer: number;
};

export const TYPOLOGIES: Record<Typologie, ParametresTypologie> = {
  urbain: {
    id: "urbain",
    libelle: "Quartier urbain",
    zoneCgp: "Zone urbaine",
    caMoyen: keur(2194.1),
    partOfficines: 0.3563,
    fraisPersonnel: 0.1102,
    multiplicateurLoyer: 1.1,
  },
  rural: {
    id: "rural",
    libelle: "Rurale / bourg",
    zoneCgp: "Zone rurale",
    caMoyen: keur(2342.1),
    partOfficines: 0.3104,
    fraisPersonnel: 0.1034,
    multiplicateurLoyer: 0.85,
  },
  petite_ville: {
    id: "petite_ville",
    libelle: "Petite ville / péri-urbaine",
    zoneCgp: "Gros bourg",
    caMoyen: keur(2763.3),
    partOfficines: 0.256,
    fraisPersonnel: 0.1109,
    multiplicateurLoyer: 1,
  },
  centre_commercial: {
    id: "centre_commercial",
    libelle: "Centre commercial",
    zoneCgp: "Centre commercial",
    caMoyen: keur(3905.6),
    partOfficines: 0.0776,
    fraisPersonnel: 0.1196,
    multiplicateurLoyer: 1.4,
  },
};

export const TYPOLOGIES_ORDRE: readonly Typologie[] = ["urbain", "rural", "petite_ville", "centre_commercial"];
