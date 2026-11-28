import { describe, expect, it } from "vitest";
import { basculerTri, lireNote, trierFilms, TRI_PAR_DEFAUT } from "./tri";
import type { FilmWatchlist } from "./types";

const dispoSur = (id: number) => ({ abonnement: [{ id, nom: "X", logo: null }], location: [], achat: [], lien: null });
const f = (id: number, p: Partial<FilmWatchlist> = {}): FilmWatchlist => ({
  id,
  media: "film",
  titre: `T${id}`,
  annee: 2000,
  affiche: null,
  statut: "a_voir",
  ajouteLe: `2026-01-0${id}T00:00:00Z`,
  genres: [],
  note: 7,
  dispo: null,
  ...p,
});
const ids = (l: FilmWatchlist[]) => l.map((x) => x.id);
const AUCUNE = new Set<number>();

describe("trierFilms", () => {
  it("note : meilleure d'abord, inversible, notes absentes toujours en dernier", () => {
    const l = [f(1, { note: 6 }), f(2, { note: null }), f(3, { note: 9 })];
    expect(ids(trierFilms(l, { critere: "note", inverse: false }, AUCUNE))).toEqual([3, 1, 2]);
    expect(ids(trierFilms(l, { critere: "note", inverse: true }, AUCUNE))).toEqual([1, 3, 2]);
  });
  it("année : plus récent d'abord, années absentes en dernier", () => {
    const l = [f(1, { annee: 1990 }), f(2, { annee: null }), f(3, { annee: 2020 })];
    expect(ids(trierFilms(l, { critere: "annee", inverse: false }, AUCUNE))).toEqual([3, 1, 2]);
    expect(ids(trierFilms(l, { critere: "annee", inverse: true }, AUCUNE))).toEqual([1, 3, 2]);
  });
  it("à égalité, le dernier ajouté passe devant", () => {
    const l = [f(1, { note: 8 }), f(2, { note: 8 }), f(3, { note: 8 })];
    expect(ids(trierFilms(l, { critere: "note", inverse: false }, AUCUNE))).toEqual([3, 2, 1]);
  });
  it("ajout : plus récent d'abord, puis inversé", () => {
    const l = [f(2), f(3), f(1)];
    expect(ids(trierFilms(l, { critere: "ajout", inverse: false }, AUCUNE))).toEqual([3, 2, 1]);
    expect(ids(trierFilms(l, { critere: "ajout", inverse: true }, AUCUNE))).toEqual([1, 2, 3]);
  });
  it("titre : A à Z sans tenir compte de la casse ni des accents, puis inversé", () => {
    const l = [f(1, { titre: "zorro" }), f(2, { titre: "Éclair" }), f(3, { titre: "alien" })];
    expect(ids(trierFilms(l, { critere: "titre", inverse: false }, AUCUNE))).toEqual([3, 2, 1]);
    expect(ids(trierFilms(l, { critere: "titre", inverse: true }, AUCUNE))).toEqual([1, 2, 3]);
  });
  it("recommandé : mes plateformes d'abord, puis les derniers ajouts", () => {
    const l = [f(1, { dispo: dispoSur(8) }), f(2), f(3)];
    expect(ids(trierFilms(l, TRI_PAR_DEFAUT, new Set([8])))).toEqual([1, 3, 2]);
  });
  it("ne modifie pas la liste d'origine", () => {
    const l = [f(1, { note: 1 }), f(2, { note: 9 })];
    trierFilms(l, { critere: "note", inverse: false }, AUCUNE);
    expect(ids(l)).toEqual([1, 2]);
  });
});

describe("basculerTri", () => {
  it("un nouveau critère prend son sens naturel", () => {
    expect(basculerTri({ critere: "note", inverse: true }, "annee")).toEqual({ critere: "annee", inverse: false });
  });
  it("le critère actif s'inverse", () => {
    expect(basculerTri({ critere: "note", inverse: false }, "note")).toEqual({ critere: "note", inverse: true });
  });
  it("« Recommandé » ne s'inverse pas", () => {
    expect(basculerTri(TRI_PAR_DEFAUT, "recommande")).toEqual(TRI_PAR_DEFAUT);
  });
});

describe("lireNote", () => {
  it("accepte nombres et chaînes numériques, arrondit à une décimale", () => {
    expect(lireNote(7.46)).toBe(7.5);
    expect(lireNote("8.1")).toBe(8.1);
  });
  it("renvoie null pour une valeur absente, nulle ou hors échelle", () => {
    for (const v of [null, undefined, 0, -1, 11, "x", NaN]) expect(lireNote(v)).toBeNull();
  });
});
