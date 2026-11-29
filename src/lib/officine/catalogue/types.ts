// Catalogue de médicaments du module Officine : une ligne par boîte (CIP13),
// construite à partir des fichiers de la base de données publique des
// médicaments (BDPM). Module neutre (ni "use server" ni "use client").

import type { Centimes } from "../argent";
import type { CategorieRemise, CategorieTva } from "../regles/donnees";

export type TypeGenerique = "princeps" | "generique" | "complement_posologique" | "generique_substituable";
export type StatutRupture = "rupture" | "tension";
/** `open_medic` : boîtes réellement délivrées ; `estime` : pondération de repli, à signaler comme estimée. */
export type SourcePoids = "open_medic" | "estime";

export type ProduitCatalogue = {
  cip13: string;
  cis: string;
  libelle: string;
  denomination: string;
  titulaire: string | null;
  /** « Prix du médicament » TTC de la BDPM, honoraire exclu. */
  prixMedicamentTtc: Centimes;
  honoraireTtc: Centimes;
  prixPublicTtc: Centimes;
  /** Prix fabricant HT reconstitué (la BDPM ne le publie pas). */
  pfht: Centimes;
  /** Prix calculé − prix BDPM, en centimes : 0 ou 1 attendu (tolérance d'arrondi). */
  ecartPrix: number;
  /** Taux de remboursement le plus élevé de la présentation (en %), ou `null`. */
  tauxRemboursement: number | null;
  groupeGenerique: string | null;
  typeGenerique: TypeGenerique | null;
  categorieRemise: CategorieRemise;
  categorieTva: CategorieTva;
  rupture: StatutRupture | null;
  /** Part de la demande de la sélection (somme = 1 sur le catalogue retenu). */
  poidsDemande: number;
  sourcePoids: SourcePoids;
};
