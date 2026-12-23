// Notes de révision données dans l'app mais que le serveur n'a peut-être pas
// encore : délai d'annulation en cours, envoi en route, file hors ligne. Une
// lecture serveur partie avant l'écriture ramènerait l'ancien état de la carte
// (compteur « à réviser » faux, carte proposée deux fois) : on les réapplique.
// Module neutre (aucun React), sans dépendance à Dexie.

import { estNoteRevision, prochainEtatCarte, type NoteRevision } from "./srs";
import type { PharmaSnapshot } from "./types";

export type NoteLocale = { carteId: string; note: NoteRevision; quand: string };

let notes: NoteLocale[] = [];

/** Garde la note, même une fois envoyée : une lecture partie plus tôt peut encore arriver. */
export function retenirNote(note: NoteLocale): void {
  notes = [...notes, note];
}

/** Note annulée, ou refusée par le serveur. */
export function oublierNote(carteId: string, quand: string): void {
  notes = notes.filter((n) => n.carteId !== carteId || n.quand !== quand);
}

export function notesRetenues(): readonly NoteLocale[] {
  return notes;
}

/** Arguments d'une action `noterCarte` en file hors ligne, ou `null` s'ils sont inattendus. */
export function noteDepuisFile(payload: unknown): NoteLocale | null {
  if (!Array.isArray(payload)) return null;
  const [carteId, note, quand] = payload;
  if (typeof carteId !== "string" || !estNoteRevision(note) || typeof quand !== "string") return null;
  return Number.isNaN(Date.parse(quand)) ? null : { carteId, note, quand };
}

/**
 * Applique les notes plus récentes que le dernier passage connu de leur carte,
 * dans l'ordre où elles ont été données : même règle que `noterCarte` côté
 * serveur, donc sans effet sur une note déjà enregistrée ou présente deux fois.
 */
export function appliquerNotes(snapshot: PharmaSnapshot, aAppliquer: readonly NoteLocale[]): PharmaSnapshot {
  if (aAppliquer.length === 0) return snapshot;
  const parCarte = new Map<string, NoteLocale[]>();
  for (const n of [...aAppliquer].sort((a, b) => Date.parse(a.quand) - Date.parse(b.quand))) {
    parCarte.set(n.carteId, [...(parCarte.get(n.carteId) ?? []), n]);
  }
  return {
    ...snapshot,
    cartes: snapshot.cartes.map((carte) => {
      let etat = carte;
      for (const { note, quand } of parCarte.get(carte.id) ?? []) {
        if (etat.dernier_passage && Date.parse(etat.dernier_passage) >= Date.parse(quand)) continue;
        etat = { ...etat, ...prochainEtatCarte(etat, note, new Date(quand)) };
      }
      return etat;
    }),
  };
}
