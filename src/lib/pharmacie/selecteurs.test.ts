import { describe, expect, it } from "vitest";
import { cartesARevoir, rechercherNotions, statsMatiere } from "./selecteurs";
import type { PharmaSnapshot } from "./types";

function notion(id: string, titre: string, contenu: string, tags: string[] = []) {
  return { id, chapitre_id: "c1", titre, contenu, tags, ordre: 0, created_at: "2026-10-01T00:00:00Z", updated_at: "2026-10-01T00:00:00Z" };
}

const SNAP: PharmaSnapshot = {
  genereLe: "2026-10-01T00:00:00Z",
  matieres: [{ id: "m1", nom: "Pharmacologie", ordre: 0, created_at: "" }],
  chapitres: [{ id: "c1", matiere_id: "m1", nom: "Cardio", ordre: 0, created_at: "" }],
  notions: [
    notion("n1", "IEC", "Les IEC baissent la tension artérielle.", ["hypertension"]),
    notion("n2", "Amoxicilline", "Antibiotique de la famille des pénicillines.", ["antibiotique"]),
  ],
  cartes: [
    { id: "k1", notion_id: "n1", molecule_id: null, question: "q", reponse: "r", echeance: "2026-09-30T00:00:00Z", intervalle_jours: 10, facilite: 2.5, repetitions: 3, dernier_passage: null },
    { id: "k2", notion_id: "n2", molecule_id: null, question: "q", reponse: "r", echeance: "2026-10-05T00:00:00Z", intervalle_jours: 1, facilite: 2.5, repetitions: 1, dernier_passage: null },
  ],
};

describe("rechercherNotions", () => {
  it("ignore accents et casse", () => {
    expect(rechercherNotions(SNAP, "ARTERIELLE").map((r) => r.notion.id)).toEqual(["n1"]);
  });
  it("tolère une faute de frappe sur les mots de 4 lettres et plus", () => {
    expect(rechercherNotions(SNAP, "amoxicillne").map((r) => r.notion.id)).toEqual(["n2"]);
  });
  it("classe le titre avant le contenu", () => {
    const snap = { ...SNAP, notions: [notion("a", "Autre", "parle des IEC"), notion("b", "IEC", "x")] };
    expect(rechercherNotions(snap, "iec").map((r) => r.notion.id)).toEqual(["b", "a"]);
  });
  it("renvoie vide pour une requête trop courte", () => {
    expect(rechercherNotions(SNAP, "a")).toEqual([]);
  });
});

describe("cartes et stats", () => {
  it("cartesARevoir ne garde que les échéances passées", () => {
    expect(cartesARevoir(SNAP.cartes, new Date("2026-10-01T12:00:00Z")).map((c) => c.id)).toEqual(["k1"]);
  });
  it("cartesARevoir compte en jours de Paris, pas à l'heure près", () => {
    const carte = (echeance: string) => [{ ...SNAP.cartes[0], echeance }];
    // Revue la veille à 21 h (Paris) pour « 1 j » : due dès 8 h le lendemain.
    expect(cartesARevoir(carte("2026-10-02T19:00:00Z"), new Date("2026-10-02T06:00:00Z"))).toHaveLength(1);
    // 23 h 30 à Paris la veille : pas encore due ; 0 h 30 : due (22 h 30 UTC, encore la veille en UTC).
    expect(cartesARevoir(carte("2026-10-02T19:00:00Z"), new Date("2026-10-01T21:30:00Z"))).toHaveLength(0);
    expect(cartesARevoir(carte("2026-10-02T19:00:00Z"), new Date("2026-10-01T22:30:00Z"))).toHaveLength(1);
  });
  it("statsMatiere compte notions, cartes et cartes acquises", () => {
    expect(statsMatiere(SNAP, "m1")).toEqual({ chapitres: 1, notions: 2, cartes: 2, acquises: 1 });
  });
});

describe("rechercherNotions : écriture des mots", () => {
  const trouve = (contenu: string, requete: string) =>
    rechercherNotions({ ...SNAP, notions: [notion("x", "Fiche", contenu)] }, requete).length === 1;
  it.each([
    ["Inhibe l’enzyme de conversion", "l'enzyme de conversion"],
    ["Les β-bloquants ralentissent le cœur", "beta-bloquants"],
    ["Les bêta-bloquants", "β bloquants"],
    ["Apport en vitamine B₁₂", "b12"],
    ["Ralentit le cœur", "coeur"],
    ["Dose : 0,5 mg", "0.5 mg"],
    ["Dose : 25 µg", "25 μg"],
  ])("« %s » se trouve avec « %s »", (contenu, requete) => {
    expect(trouve(contenu, requete)).toBe(true);
  });
  it("ne trouve pas n'importe quoi", () => {
    expect(trouve("Les β-bloquants", "alpha-bloquants")).toBe(false);
  });
});
