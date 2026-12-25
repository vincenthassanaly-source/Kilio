// Passage entre le moteur (pièces comptables, état de partie) et la base :
// lignes du journal au format de la table `officine_ecritures` (colonnes en
// snake_case, montants en centimes), et lecture contrôlée de l'état JSON
// relu depuis la base. Module neutre (ni "use server" ni "use client").

import { lireMarque } from "./missions/progression";
import type { Centimes } from "./argent";
import type { Journal, Piece } from "./compta/ecritures";
import type { EtatOfficine } from "./moteur/etat";
import { fournisseursInitiaux } from "./moteur/fournisseurs";

export type LigneEcritureBase = {
  piece: string;
  date: string;
  journal: Journal;
  libelle: string;
  compte: string;
  debit_cts: Centimes;
  credit_cts: Centimes;
};

/** Une ligne de base par ligne de pièce, dans l'ordre. */
export function lignesPourBase(pieces: readonly Piece[]): LigneEcritureBase[] {
  return pieces.flatMap((p) =>
    p.lignes.map((l) => ({
      piece: p.id,
      date: p.date,
      journal: p.journal,
      libelle: p.libelle,
      compte: l.compte,
      debit_cts: l.debit,
      credit_cts: l.credit,
    })),
  );
}

/** Regroupe les lignes de base en pièces, dans l'ordre de première apparition. */
export function piecesDepuisLignes(lignes: readonly LigneEcritureBase[]): Piece[] {
  const parId = new Map<string, Piece>();
  for (const l of lignes) {
    let piece = parId.get(l.piece);
    if (!piece) {
      piece = { id: l.piece, date: l.date, journal: l.journal, libelle: l.libelle, lignes: [] };
      parId.set(l.piece, piece);
    }
    piece.lignes.push({ compte: l.compte, debit: Number(l.debit_cts), credit: Number(l.credit_cts) });
  }
  return [...parId.values()];
}

const estNombre = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const toutesNombres = (v: unknown): boolean => estObjet(v) && Object.values(v).every(estNombre);

/** Relit un état stocké en base : refuse tout ce qui n'a pas la forme attendue plutôt que de laisser le moteur planter plus loin. */
export function lireEtat(brut: unknown): EtatOfficine {
  const illisible = () => new Error("L'état de la partie est illisible.");
  if (!estObjet(brut) || brut.version !== 1) throw illisible();
  if (!Number.isInteger(brut.semaine) || (brut.semaine as number) < 0) throw illisible();
  if (!estNombre(brut.graine) || !estNombre(brut.stockCout) || !estNombre(brut.chiffreAffaires)) throw illisible();
  if (typeof brut.dateDebut !== "string" || typeof brut.typologie !== "string") throw illisible();
  if (!toutesNombres(brut.soldes) || !toutesNombres(brut.decisions)) throw illisible();
  if (!Array.isArray(brut.coutsRecents) || !brut.coutsRecents.every(estNombre)) throw illisible();
  if (!Array.isArray(brut.encaissements) || !Array.isArray(brut.decaissements)) throw illisible();
  if (!estObjet(brut.marche) || !estObjet(brut.profil) || !estObjet(brut.pret)) throw illisible();
  if (brut.mission !== undefined && lireMarque(brut.mission) === null) throw illisible();
  // Parties créées avant le jalon 6 : laboratoires aux conditions de départ.
  if (brut.fournisseurs === undefined) {
    return { ...(brut as unknown as EtatOfficine), fournisseurs: fournisseursInitiaux((brut.decisions as { remiseGeneriques: number }).remiseGeneriques) };
  }
  if (!estObjet(brut.fournisseurs)) throw illisible();
  return brut as unknown as EtatOfficine;
}
