// Familles agrégées : les produits dont les prix sont libres (OTC, parapharmacie,
// dispositifs médicaux) n'existent pas dans la BDPM. Ils sont modélisés par
// famille, avec TVA et, quand une source existe, part du chiffre d'affaires et
// taux de marge. Les valeurs inconnues restent `null` : elles seront calibrées
// au jalon 4 pour retrouver la marge brute globale moyenne (28,3 % du CA, CGP
// 2024), plutôt que d'inventer des chiffres.

import type { Confiance } from "../regles/types";
import type { CategorieTva } from "../regles/donnees";

export type FamilleAgregee = {
  id: string;
  libelle: string;
  categorieTva: CategorieTva;
  /** Part indicative du chiffre d'affaires, ou `null` si non sourcée. */
  partDuCa: number | null;
  /** Taux de marge commerciale (marge / prix HT), ou `null` si non sourcé. */
  tauxMarge: number | null;
  confiance: Confiance;
  note: string;
};

export const FAMILLES_AGREGEES: readonly FamilleAgregee[] = [
  {
    id: "medication_familiale",
    libelle: "Médication familiale (non remboursable, avec AMM)",
    categorieTva: "non_remboursable_amm",
    partDuCa: null,
    tauxMarge: null,
    confiance: "N",
    note: "Prix libres. Part et marge à calibrer au jalon 4 sur la marge brute globale.",
  },
  {
    id: "parapharmacie",
    libelle: "Parapharmacie, hygiène, cosmétique",
    categorieTva: "parapharmacie",
    partDuCa: 0.08,
    tauxMarge: 0.4,
    confiance: "C",
    note: "Environ 8 % du CA avec 35 à 45 % de marge (Officein, blog : à recouper). Valeur centrale de la fourchette retenue.",
  },
  {
    id: "dispositifs_medicaux",
    libelle: "Dispositifs médicaux et matériel",
    categorieTva: "dispositif_reduit",
    partDuCa: null,
    tauxMarge: null,
    confiance: "N",
    note: "Certains dispositifs à 5,5 %, d'autres à 10 % (Impera : confiance C). Marge à calibrer.",
  },
  {
    id: "complements_alimentaires",
    libelle: "Compléments alimentaires",
    categorieTva: "parapharmacie",
    partDuCa: null,
    tauxMarge: null,
    confiance: "N",
    note: "TVA à 20 %. Part et marge à calibrer.",
  },
];
