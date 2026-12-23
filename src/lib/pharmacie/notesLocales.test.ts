import { describe, expect, it } from "vitest";
import { appliquerNotes, noteDepuisFile, notesRetenues, oublierNote, retenirNote } from "./notesLocales";
import type { PharmaSnapshot } from "./types";

const carte = {
  id: "k1",
  notion_id: "n1",
  molecule_id: null,
  question: "Q",
  reponse: "R",
  echeance: "2026-10-01T00:00:00.000Z",
  intervalle_jours: 0,
  facilite: 2.5,
  repetitions: 0,
  dernier_passage: null as string | null,
};
const snap = (partiel: Partial<typeof carte> = {}) =>
  ({ matieres: [], chapitres: [], notions: [], cartes: [{ ...carte, ...partiel }], genereLe: "" }) as PharmaSnapshot;

const A_REVOIR = { carteId: "k1", note: "a-revoir", quand: "2026-10-01T10:00:00.000Z" } as const;
const BIEN = { carteId: "k1", note: "bien", quand: "2026-10-01T10:05:00.000Z" } as const;

describe("appliquerNotes", () => {
  it("réapplique dans l'ordre les notes que la lecture serveur ne connaît pas", () => {
    const [k] = appliquerNotes(snap(), [BIEN, A_REVOIR]).cartes;
    expect(k).toMatchObject({ intervalle_jours: 1, repetitions: 1, facilite: 2.3, dernier_passage: BIEN.quand });
  });

  it("ne compte pas deux fois une note déjà enregistrée ou en double", () => {
    const dejaFaite = snap({ intervalle_jours: 1, repetitions: 1, dernier_passage: "2026-10-01T10:05:00+00:00" });
    expect(appliquerNotes(dejaFaite, [BIEN]).cartes).toEqual(dejaFaite.cartes);
    expect(appliquerNotes(snap(), [BIEN, BIEN]).cartes[0].repetitions).toBe(1);
  });
});

describe("notes retenues", () => {
  it("oublie la note annulée et garde les autres", () => {
    retenirNote(A_REVOIR);
    retenirNote(BIEN);
    oublierNote("k1", BIEN.quand);
    expect(notesRetenues()).toEqual([A_REVOIR]);
    oublierNote("k1", A_REVOIR.quand);
  });
  it("ignore une action en file mal formée", () => {
    expect(noteDepuisFile(["k1", "bien", BIEN.quand])).toEqual(BIEN);
    expect(noteDepuisFile(["k1", "nul", BIEN.quand])).toBeNull();
    expect(noteDepuisFile(["k1", "bien", "hier"])).toBeNull();
    expect(noteDepuisFile(undefined)).toBeNull();
  });
});
