// Effet estimé d'un réglage, calculé par le moteur lui-même (aucune règle à part) : on joue les mêmes semaines
// deux fois, avec le réglage choisi puis avec une valeur de référence, et on compare. Le moteur est déterministe
// (même graine, même semaine = même demande) : l'écart ne vient que du réglage. Module neutre.

import type { Centimes } from "./argent";
import type { Decisions, EtatOfficine } from "./moteur/etat";
import { simulerSemaines } from "./moteur/semaine";

/** Horizon de l'estimation : un trimestre, le temps que le stock rejoigne sa cible (un quart de l'écart par semaine). */
export const HORIZON_EFFET_SEMAINES = 13;

export type Bilan = {
  /** Stock (à son coût d'achat) en fin de période. */
  stock: Centimes;
  /** Trésorerie en fin de période. */
  tresorerie: Centimes;
  /** Chiffre d'affaires cumulé sur la période. */
  chiffreAffaires: Centimes;
  /** Marge brute globale cumulée sur la période. */
  marge: Centimes;
};

/** Position de la partie : l'état de départ d'une simulation ne dépend que de la partie, de sa semaine et de sa dernière mise à jour. */
export type PositionPartie = { id: string; semaine: number; majLe?: string };

// Position de partie → bilans déjà simulés, par jeu de réglages : un geste ne relance que ce qui a changé.
const cache = new Map<string, Map<string, Bilan>>();
const POSITIONS_MAX = 8;
const BILANS_MAX = 200;

/** Joue `HORIZON_EFFET_SEMAINES` semaines à partir de l'état de la partie à cette position, avec ces réglages. */
export function bilanSimule(position: PositionPartie, etat: EtatOfficine, decisions: Decisions): Bilan {
  // La date de mise à jour distingue deux passages par la même semaine (retour arrière puis nouvelles semaines jouées).
  const clePosition = `${position.id}:${position.semaine}:${position.majLe ?? ""}`;
  let parReglages = cache.get(clePosition);
  if (!parReglages) {
    if (cache.size >= POSITIONS_MAX) cache.delete(cache.keys().next().value!);
    cache.set(clePosition, (parReglages = new Map()));
  }
  const cle = JSON.stringify(decisions);
  const connu = parReglages.get(cle);
  if (connu) return connu;

  const { etat: fin, rapports } = simulerSemaines({ ...etat, decisions }, HORIZON_EFFET_SEMAINES);
  const bilan: Bilan = {
    stock: fin.stockCout,
    tresorerie: fin.soldes["512"] ?? 0,
    chiffreAffaires: rapports.reduce((s, r) => s + r.chiffreAffaires, 0),
    marge: rapports.reduce((s, r) => s + r.margeBruteGlobale, 0),
  };
  if (parReglages.size >= BILANS_MAX) parReglages.clear();
  parReglages.set(cle, bilan);
  return bilan;
}

/** Écart (réglages choisis − mêmes réglages avec `cle` à `reference`) sur `HORIZON_EFFET_SEMAINES` semaines. */
export function effetDUnReglage(
  position: PositionPartie,
  etat: EtatOfficine,
  decisions: Decisions,
  cle: keyof Decisions,
  reference: number,
): Bilan {
  const choisi = bilanSimule(position, etat, decisions);
  const base = bilanSimule(position, etat, { ...decisions, [cle]: reference });
  return {
    stock: choisi.stock - base.stock,
    tresorerie: choisi.tresorerie - base.tresorerie,
    chiffreAffaires: choisi.chiffreAffaires - base.chiffreAffaires,
    marge: choisi.marge - base.marge,
  };
}
