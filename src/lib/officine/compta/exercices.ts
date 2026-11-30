// Exercices comptables d'une partie (une année civile chacun) : liste, pièces d'un exercice et pièces
// jusqu'à sa fin. Pur : ne lit ni base ni horloge. Module neutre (ni "use server" ni "use client").

import type { DateISO } from "../calendrier";
import type { Piece } from "./ecritures";

export type Exercice = {
  annee: number;
  /** Vrai quand la pièce de clôture du 31 décembre est passée. */
  cloture: boolean;
  /** Première et dernière date d'écriture de l'exercice (la clôture comprise quand il est clos). */
  debut: DateISO;
  fin: DateISO;
};

/** Pièce de clôture : solde les comptes 6 et 7 vers le compte 120 (voir `ecritureCloture`). */
export const estPieceDeCloture = (piece: Piece): boolean => piece.journal === "OD" && piece.libelle.startsWith("Clôture de l'exercice");

const anneeDe = (date: string): number => Number(date.slice(0, 4));

/** Exercices présents dans le journal, du plus ancien au plus récent (le dernier est l'exercice en cours). */
export function exercices(pieces: readonly Piece[]): Exercice[] {
  const parAnnee = new Map<number, Omit<Exercice, "annee">>();
  for (const piece of pieces) {
    const annee = anneeDe(piece.date);
    const courant = parAnnee.get(annee) ?? { debut: piece.date, fin: piece.date, cloture: false };
    if (piece.date < courant.debut) courant.debut = piece.date;
    if (piece.date > courant.fin) courant.fin = piece.date;
    if (estPieceDeCloture(piece)) courant.cloture = true;
    parAnnee.set(annee, courant);
  }
  return [...parAnnee].sort(([a], [b]) => a - b).map(([annee, e]) => ({ annee, ...e }));
}

/**
 * Pièces qui composent le compte de résultat d'un exercice : celles de l'année SANS la clôture,
 * qui solderait justement les comptes de charges et de produits (le résultat d'un exercice clos
 * se lirait alors à zéro).
 */
export function piecesDeLExercice(pieces: readonly Piece[], annee: number): Piece[] {
  return pieces.filter((piece) => anneeDe(piece.date) === annee && !estPieceDeCloture(piece));
}

/** Pièces jusqu'à la fin de l'exercice (clôture comprise) : pour le bilan, la balance et le journal à cette date. */
export function piecesJusquaLaFin(pieces: readonly Piece[], annee: number): Piece[] {
  return pieces.filter((piece) => anneeDe(piece.date) <= annee);
}
