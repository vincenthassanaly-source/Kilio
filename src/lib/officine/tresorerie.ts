// D'où vient l'écart de trésorerie d'une semaine : les mouvements du compte 512 (banque) de ses pièces, rangés par
// nature d'après le compte de contrepartie. Pur : lit les pièces déjà écrites par le moteur, ne le modifie pas.
// Module neutre (ni "use server" ni "use client").

import type { Centimes } from "./argent";
import type { Piece } from "./compta/ecritures";

export type FluxTresorerie = {
  /** Argent entré : ventes payées au comptoir et tiers payant encaissé. */
  encaissements: Centimes;
  /** Argent sorti pour régler les fournisseurs (laboratoires, grossiste). Montants sortis en positif. */
  fournisseurs: Centimes;
  /** Échéance du prêt de reprise (capital et intérêts). */
  emprunt: Centimes;
  /** Personnel (salaires, cotisations), loyer et charges externes, TVA et impôts. */
  charges: Centimes;
};

/** Range chaque pièce qui touche la banque : entrée, fournisseurs (401), emprunt (16x), sinon charges. */
export function fluxDeTresorerie(pieces: readonly Piece[]): FluxTresorerie {
  const flux: FluxTresorerie = { encaissements: 0, fournisseurs: 0, emprunt: 0, charges: 0 };
  for (const piece of pieces) {
    const net = piece.lignes.reduce((s, l) => (l.compte === "512" ? s + l.debit - l.credit : s), 0);
    if (net === 0) continue;
    const comptes = piece.lignes.map((l) => l.compte);
    if (net > 0) flux.encaissements += net;
    else if (comptes.some((c) => c.startsWith("401"))) flux.fournisseurs -= net;
    else if (comptes.some((c) => c.startsWith("16"))) flux.emprunt -= net;
    else flux.charges -= net;
  }
  return flux;
}

/** Écart de trésorerie de la semaine : ce qui est entré moins ce qui est sorti. */
export const variationTresorerie = (f: FluxTresorerie): Centimes => f.encaissements - f.fournisseurs - f.emprunt - f.charges;
