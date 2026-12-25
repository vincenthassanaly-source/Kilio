// Les chiffres du jeu en mots simples : un libellé que tout le monde comprend, puis le terme exact du métier.
// Module neutre (ni "use server" ni "use client").

import type { CleIndicateur } from "./glossaire";

export type EnClair = {
  /** Libellé en mots simples, lu en premier. */
  clair: string;
  /** Terme exact du métier, affiché en petit. */
  exact: string;
  /** Notion du glossaire qui définit ce chiffre lui-même ; absente quand le glossaire n'en a pas. */
  termeId?: string;
  /** Définition courte, pour les chiffres sans notion propre. */
  enBref?: string;
  /** Notions voisines, à lire ensuite. */
  notions: readonly string[];
};

export const EN_CLAIR: Record<CleIndicateur, EnClair> = {
  chiffreAffaires: {
    clair: "Ce que tu as vendu",
    exact: "chiffre d'affaires hors taxes",
    enBref: "Tout ce que l'officine a facturé, sans la TVA. Ce n'est pas ce que tu gagnes : il reste à payer les produits vendus et les charges.",
    notions: ["honoraires-dispensation"],
  },
  margeBruteGlobale: {
    clair: "Ce que tu gagnes sur les ventes",
    exact: "marge brute globale",
    termeId: "mbg",
    notions: ["mdl", "honoraires-dispensation", "remise-generiques"],
  },
  ebe: {
    clair: "Ce qui reste après les charges courantes",
    exact: "excédent brut d'exploitation (EBE)",
    termeId: "ebe",
    notions: ["mbg", "caf"],
  },
  tresorerie: {
    clair: "Ce que tu as en banque",
    exact: "trésorerie",
    enBref: "L'argent disponible sur le compte de l'officine. Une officine peut bien gagner sa vie et manquer d'argent en banque : le stock et les délais de paiement en immobilisent une partie.",
    notions: ["bfr", "fonds-de-roulement", "tiers-payant"],
  },
  joursDeStock: {
    clair: "Ton stock d'avance",
    exact: "couverture du stock",
    termeId: "rotation-jours-de-stock",
    notions: ["taux-de-service", "demarque"],
  },
  tauxDeService: {
    clair: "Les demandes servies tout de suite",
    exact: "taux de service",
    termeId: "taux-de-service",
    notions: ["rotation-jours-de-stock"],
  },
  remiseGeneriques: {
    clair: "Ce que les labos te remisent",
    exact: "remise sur les génériques",
    termeId: "remise-generiques",
    notions: ["plafond-remise", "engagement-volume", "achat-direct"],
  },
};
