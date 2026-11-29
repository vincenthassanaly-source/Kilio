// Une règle réglementaire ou économique datée : la valeur, sa période de
// validité, sa source et le niveau de confiance de cette source. Le moteur et
// l'interface s'en servent pour expliquer chaque chiffre (« règle utilisée,
// source, confiance ») au lieu de l'afficher sans origine.
// Module neutre (ni "use server" ni "use client").

import type { Centimes } from "../argent";
import type { DateISO } from "../calendrier";

/**
 * A : source officielle lue directement (ameli, Légifrance, BDPM).
 * B : source sectorielle fiable, ou source officielle seulement citée par un tiers.
 * C : blog ou chiffre isolé, à recouper.
 * N : non sourcé : connaissance générale ou hypothèse de modélisation.
 */
export type Confiance = "A" | "B" | "C" | "N";

export type Source = {
  libelle: string;
  reference?: string;
  url?: string;
};

export type RegleDatee<T> = {
  /** Premier jour d'application (inclus). */
  valableDu: DateISO;
  /** Dernier jour d'application (inclus), `null` = encore en vigueur. */
  valableAu: DateISO | null;
  valeur: T;
  source: Source;
  confiance: Confiance;
  note?: string;
};

/** Tranche de barème : s'applique à la partie du montant comprise entre `de` (exclu) et `jusqua` (inclus). */
export type Tranche = {
  de: Centimes;
  /** `null` = sans limite haute. */
  jusqua: Centimes | null;
  taux: number;
};
