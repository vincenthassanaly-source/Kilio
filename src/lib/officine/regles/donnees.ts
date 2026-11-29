// Données réglementaires et économiques du module Officine, issues du dossier
// de recherche (docs/officine/recherche-v1.md). Aucune logique ici : des
// valeurs datées, sourcées, avec leur niveau de confiance.
//
// Règles « figées à la date de collecte » (29 nov. 2026) : une règle dont
// l'historique n'est pas modélisé commence à DEBUT_SIMULABLE (début de la
// période que le moteur accepte de simuler), pas à sa vraie date d'entrée en
// vigueur. Les seules évolutions futures sont les réformes de reformes.ts.

import type { Centimes } from "../argent";
import type { RegleDatee, Source, Tranche } from "./types";

export const DEBUT_SIMULABLE = "2026-01-01";

const SOURCE_MDL: Source = {
  libelle: "Arrêté du 12 novembre 2018, annexe B (barème de marge du pharmacien d'officine)",
  reference: "JORFTEXT000037611571",
  url: "https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000037611571",
};

const SOURCE_AMELI_HONORAIRES: Source = {
  libelle: "ameli.fr : Les honoraires et actes des pharmaciens",
  url: "https://www.ameli.fr/pharmacien/exercice-professionnel/remunerations/honoraires-actes-pharmaciens",
};

const SOURCE_TVA: Source = {
  libelle: "Taux de TVA applicables à l'officine (CGI art. 278 quater et 281 octies), via hayot-expertise.fr",
};

const SOURCE_LFSS_2026: Source = {
  libelle: "LFSS 2026, article 37 (plafonds de remises des médicaments)",
  url: "https://www.fspf.fr/wp-content/uploads/2026/01/LFSS-2026-changements-pour-officine.pdf",
};

const SOURCE_GROSSISTE: Source = {
  libelle: "Arrêté du 3 août 2026 (barème de marge de la vente en gros), JO du 11 août 2026",
  reference: "JORFTEXT000054658822",
  url: "https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000054658822",
};

const SOURCE_COTISATIONS: Source = {
  libelle: "Cotisations sociales des pharmaciens 2026 (CAVP et Urssaf), via Weblex",
  url: "https://alexma-audit.com/chiffres-et-baremes/tableau-des-cotisations-sociales-dues-par-les-pharmaciens-annee-2026",
};

const SOURCE_SALAIRES: Source = {
  libelle: "Grille des salaires de la pharmacie d'officine 2026 (IDCC 1996), via team-officine.fr",
  url: "https://www.team-officine.fr/grille-salaires-pharmacie",
};

const SOURCE_IS: Source = {
  libelle: "Impôt sur les sociétés, taux réduit PME (15 % jusqu'à 42 500 €, 25 % au-delà), via pharmaly.fr",
  url: "https://pharmaly.fr/impot-sur-les-societes-en-officine-ce-que-paie-votre-pharmacie/",
};

// ── Marge dégressive lissée du pharmacien (médicaments remboursables) ────────

/** Barème par tranche de prix fabricant HT, en centimes (à partir du 1er janvier 2020). */
export const BAREME_MARGE_OFFICINE: readonly RegleDatee<readonly Tranche[]>[] = [
  {
    valableDu: "2020-01-01",
    valableAu: null,
    valeur: [
      { de: 0, jusqua: 191, taux: 0.1 },
      { de: 191, jusqua: 2290, taux: 0.07 },
      { de: 2290, jusqua: 15000, taux: 0.055 },
      { de: 15000, jusqua: 193000, taux: 0.05 },
      { de: 193000, jusqua: null, taux: 0 },
    ],
    source: SOURCE_MDL,
    confiance: "A",
    note: "Le barème 2019 (10 / 13 / 6 / 6 %, plafond à 1 600 €) est caduc.",
  },
];

// ── Honoraires de dispensation ───────────────────────────────────────────────

export type CodeHonoraire = "HDR" | "HDA" | "HDE" | "HC" | "HG" | "HB";

export const LIBELLES_HONORAIRES: Record<CodeHonoraire, string> = {
  HDR: "Honoraire à l'ordonnance",
  HDA: "Honoraire à l'ordonnance, enfant de moins de 3 ans ou patient de plus de 70 ans",
  HDE: "Honoraire à l'ordonnance comportant des médicaments dits spécifiques",
  HC: "Honoraire pour ordonnance complexe",
  HG: "Honoraire par conditionnement trimestriel",
  HB: "Honoraire de dispensation par boîte",
};

const SOURCE_BDPM: Source = {
  libelle: "Base de données publique des médicaments (BDPM), fichier des présentations",
  url: "https://base-donnees-publique.medicaments.gouv.fr/telechargement",
};

const honoraire = (valeur: Centimes, note?: string, source: Source = SOURCE_AMELI_HONORAIRES): RegleDatee<Centimes>[] => [
  {
    valableDu: DEBUT_SIMULABLE,
    valableAu: null,
    valeur,
    source,
    confiance: "A",
    note,
  },
];

/** Montants HT en centimes (métropole). Les honoraires de garde ne sont pas modélisés en v1. */
export const HONORAIRES_HT: Record<CodeHonoraire, readonly RegleDatee<Centimes>[]> = {
  HDR: honoraire(60),
  HDA: honoraire(165, "1,65 € HT depuis le 1er janvier 2026 (1,55 € auparavant)."),
  HDE: honoraire(350),
  HC: honoraire(30),
  HG: honoraire(270),
  HB: honoraire(
    100,
    "1,00 € HT, soit 1,02 € TTC par boîte : valeur observée sur 11 850 présentations de la BDPM (2,76 € TTC en conditionnement trimestriel, identique à HG).",
    SOURCE_BDPM,
  ),
};

// ── TVA ──────────────────────────────────────────────────────────────────────

export type CategorieTva = "remboursable" | "non_remboursable_amm" | "dispositif_reduit" | "parapharmacie" | "honoraires";

const tva = (taux: number, note?: string): RegleDatee<number>[] => [
  { valableDu: DEBUT_SIMULABLE, valableAu: null, valeur: taux, source: SOURCE_TVA, confiance: "B", note },
];

export const TAUX_TVA: Record<CategorieTva, readonly RegleDatee<number>[]> = {
  remboursable: tva(0.021),
  non_remboursable_amm: tva(0.1, "Médicaments non remboursables disposant d'une AMM."),
  dispositif_reduit: tva(0.055, "Certains dispositifs médicaux (d'autres sont à 10 %)."),
  parapharmacie: tva(0.2, "Parapharmacie, hygiène, compléments alimentaires et autres produits."),
  honoraires: tva(0.021, "Déduit des tarifs ameli : 0,60 € HT → 0,61 € TTC, 1,65 € HT → 1,68 € TTC."),
};

// ── Plafonds légaux de remises commerciales ──────────────────────────────────

export type CategorieRemise = "generique" | "biosimilaire" | "autre_remboursable";

const plafond = (taux: number, note: string): RegleDatee<number>[] => [
  { valableDu: DEBUT_SIMULABLE, valableAu: null, valeur: taux, source: SOURCE_LFSS_2026, confiance: "B", note },
];

/**
 * Plafond en part du prix fabricant HT, par année civile, par ligne de produits
 * et par officine. Toute baisse exige désormais un vote du Parlement.
 */
export const PLAFONDS_REMISES: Record<CategorieRemise, readonly RegleDatee<number>[]> = {
  generique: plafond(0.4, "Génériques, hybrides substituables, princeps au même prix que leurs génériques, spécialités sous TFR."),
  biosimilaire: plafond(0.2, "Biosimilaires substituables."),
  autre_remboursable: plafond(0.025, "Autres spécialités remboursables."),
};

// ── Marge des grossistes-répartiteurs ────────────────────────────────────────

export type BaremeGrossiste = {
  /** Taux appliqué au prix fabricant HT. */
  taux: number;
  margeMin: Centimes;
  margeMax: Centimes;
  /** Prix fabricant HT au-delà duquel la marge plafonne (informatif). */
  seuilPfht: Centimes;
};

export const MARGE_GROSSISTE: readonly RegleDatee<BaremeGrossiste>[] = [
  {
    valableDu: DEBUT_SIMULABLE,
    valableAu: "2027-01-19",
    valeur: { taux: 0.0693, margeMin: 30, margeMax: 3250, seuilPfht: 46897 },
    source: {
      libelle:
        "Barème antérieur à l'arrêté du 3 août 2026 : plancher de 0,30 € (Le Pharmacien de France), taux et plafond déduits des prix BDPM",
      url: "https://lepharmaciendefrance.fr/revision-de-la-marge-grossiste-une-perte-de-100-millions-deuros-pour-le-reseau/",
    },
    confiance: "C",
    note:
      "Seul le plancher est confirmé par la presse professionnelle. Taux (6,93 %) et plafond (32,50 €) retenus parce que ce modèle " +
      "reproduit, à ±1 centime près, les 13 652 prix publics remboursables de la BDPM (novembre 2026).",
  },
  {
    valableDu: "2027-01-20",
    valableAu: null,
    valeur: { taux: 0.0693, margeMin: 22, margeMax: 3250, seuilPfht: 46897 },
    source: SOURCE_GROSSISTE,
    confiance: "B",
    note: "6,93 % du PFHT jusqu'à 468,97 €, minimum 0,22 €, plafond 32,50 € par boîte. Seul le plancher change (0,30 € → 0,22 €).",
  },
];

// ── Cotisations sociales du pharmacien titulaire (nom propre) ────────────────

export type ParametresCotisations = {
  /** Plafond annuel de la sécurité sociale. */
  pass: Centimes;
  maladie: {
    /** Points (assiette en multiples du PASS → taux) entre lesquels le taux est interpolé linéairement. */
    paliers: readonly { ratioPass: number; taux: number }[];
    plafondRatioPass: number;
    tauxAuDessus: number;
  };
  indemnitesJournalieres: { taux: number; assietteMinRatioPass: number; plafondRatioPass: number };
  allocationsFamiliales: { debutRatioPass: number; finRatioPass: number; taux: number };
  retraiteBase: { tranche1: number; tranche2: number; plafondTranche2RatioPass: number; assietteMin: Centimes };
  /** Forfaits par classe de revenu ; `revenuMax: null` = dernière classe. */
  retraiteComplementaire: readonly { revenuMax: Centimes | null; montant: Centimes }[];
  invaliditeDeces: Centimes;
  csgCrds: number;
  formationProfessionnelle: Centimes;
};

export const COTISATIONS_TITULAIRE: readonly RegleDatee<ParametresCotisations>[] = [
  {
    valableDu: DEBUT_SIMULABLE,
    valableAu: null,
    valeur: {
      pass: 4806000,
      maladie: {
        paliers: [
          { ratioPass: 0.2, taux: 0 },
          { ratioPass: 0.4, taux: 0.015 },
          { ratioPass: 0.6, taux: 0.04 },
          { ratioPass: 1.1, taux: 0.065 },
          { ratioPass: 2, taux: 0.077 },
          { ratioPass: 3, taux: 0.085 },
        ],
        plafondRatioPass: 3,
        tauxAuDessus: 0.065,
      },
      indemnitesJournalieres: { taux: 0.003, assietteMinRatioPass: 0.4, plafondRatioPass: 3 },
      allocationsFamiliales: { debutRatioPass: 1.1, finRatioPass: 1.4, taux: 0.031 },
      retraiteBase: { tranche1: 0.0873, tranche2: 0.0187, plafondTranche2RatioPass: 5, assietteMin: 540900 },
      retraiteComplementaire: [
        { revenuMax: 8536900, montant: 1056300 },
        { revenuMax: 10303100, montant: 1201600 },
        { revenuMax: 12069400, montant: 1346900 },
        { revenuMax: 13835600, montant: 1492200 },
        { revenuMax: 15601900, montant: 1637500 },
        { revenuMax: 17368100, montant: 1782800 },
        { revenuMax: 19134400, montant: 1928100 },
        { revenuMax: 20900600, montant: 2073400 },
        { revenuMax: 22666900, montant: 2218700 },
        { revenuMax: 24433100, montant: 2364000 },
        { revenuMax: null, montant: 2509300 },
      ],
      invaliditeDeces: 69600,
      csgCrds: 0.097,
      formationProfessionnelle: 12000,
    },
    source: SOURCE_COTISATIONS,
    confiance: "B",
    note:
      "PASS 2026 = 48 060 €. Retraite de base tranche 1 à 8,73 % (recalcul de juillet 2026). " +
      "Divergence CAVP (546 €) / Urssaf (573 €) sur la cotisation minimale : barème Urssaf retenu. " +
      "Hypothèses de modélisation : revenu de référence et assiette de CSG/CRDS assimilés à l'assiette sociale.",
  },
];

// ── Salaires conventionnels ──────────────────────────────────────────────────

/** Valeur du point de la convention collective, en euros. */
export const POINT_CONVENTIONNEL: readonly RegleDatee<number>[] = [
  {
    valableDu: DEBUT_SIMULABLE,
    valableAu: "2026-04-16",
    valeur: 5.215,
    source: SOURCE_SALAIRES,
    confiance: "C",
  },
  {
    valableDu: "2026-04-17",
    valableAu: null,
    valeur: 5.278,
    source: SOURCE_SALAIRES,
    confiance: "C",
    note: "Une autre source indique 5,277 € ; la grille chiffrée et la date d'application de la nouvelle classification restent à trancher.",
  },
];

// ── Impôt sur les sociétés ───────────────────────────────────────────────────

export type ParametresIs = { seuilTauxReduit: Centimes; tauxReduit: number; tauxNormal: number };

export const IMPOT_SOCIETES: readonly RegleDatee<ParametresIs>[] = [
  {
    valableDu: DEBUT_SIMULABLE,
    valableAu: null,
    valeur: { seuilTauxReduit: 4250000, tauxReduit: 0.15, tauxNormal: 0.25 },
    source: SOURCE_IS,
    confiance: "B",
    note: "Régime PME : chiffre d'affaires inférieur à 10 M€ et capital détenu par des personnes physiques.",
  },
];

/** Toutes les listes de règles par clé, pour les contrôles de cohérence. */
export const CATALOGUE_REGLES: Record<string, readonly RegleDatee<unknown>[]> = {
  "marge-officine": BAREME_MARGE_OFFICINE,
  ...Object.fromEntries(Object.entries(HONORAIRES_HT).map(([code, regles]) => [`honoraire-${code}`, regles])),
  ...Object.fromEntries(Object.entries(TAUX_TVA).map(([categorie, regles]) => [`tva-${categorie}`, regles])),
  ...Object.fromEntries(Object.entries(PLAFONDS_REMISES).map(([categorie, regles]) => [`plafond-remise-${categorie}`, regles])),
  "marge-grossiste": MARGE_GROSSISTE,
  "cotisations-titulaire": COTISATIONS_TITULAIRE,
  "point-conventionnel": POINT_CONVENTIONNEL,
  "impot-societes": IMPOT_SOCIETES,
};
