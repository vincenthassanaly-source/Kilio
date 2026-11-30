import { describe, expect, it } from "vitest";
import { aplatirEcritures } from "./compta/ecritures";
import { genererOfficine, pieceOuvertureReprise } from "./scenarios/reprise";
import { creerEtatInitial } from "./moteur/etat";
import { simulerSemaines } from "./moteur/semaine";
import { lignesPourBase, lireEtat, piecesDepuisLignes } from "./persistance";

const officine = genererOfficine({ typologie: "rural", graine: 3, dateOuverture: "2027-01-04" });
const etat = creerEtatInitial(officine);
const pieces = [pieceOuvertureReprise(officine), ...simulerSemaines(etat, 3).pieces];

describe("lireEtat et fournisseurs", () => {
  it("complète une partie créée avant les fournisseurs avec les conditions de départ", () => {
    const ancien = JSON.parse(JSON.stringify(etat)) as Record<string, unknown>;
    delete ancien.fournisseurs;
    const relu = lireEtat(ancien);
    expect(Object.keys(relu.fournisseurs).sort()).toEqual(["biopharm", "generika", "pharmedis"]);
    expect(relu.fournisseurs.generika.remise).toBe(etat.decisions.remiseGeneriques);
  });

  it("refuse des fournisseurs qui ne sont pas un objet", () => {
    const brut = JSON.parse(JSON.stringify(etat));
    expect(() => lireEtat({ ...brut, fournisseurs: [] })).toThrow("illisible");
  });
});

describe("lignesPourBase / piecesDepuisLignes", () => {
  it("aplatit les pièces en lignes de journal au format de la base", () => {
    const lignes = lignesPourBase(pieces);
    expect(lignes).toHaveLength(aplatirEcritures(pieces).length);
    expect(lignes[0]).toEqual({
      piece: "AN-1",
      date: "2027-01-04",
      journal: "AN",
      libelle: "Bilan d'ouverture",
      compte: expect.any(String),
      debit_cts: expect.any(Number),
      credit_cts: expect.any(Number),
    });
    expect(lignes.reduce((s, l) => s + l.debit_cts - l.credit_cts, 0)).toBe(0);
  });

  it("reconstitue exactement les pièces d'origine, dans le même ordre", () => {
    expect(piecesDepuisLignes(lignesPourBase(pieces))).toEqual(pieces);
  });

  it("accepte des montants renvoyés sous forme de texte par la base", () => {
    const [piece] = piecesDepuisLignes([
      { piece: "P", date: "2027-01-04", journal: "OD", libelle: "x", compte: "512", debit_cts: "100" as unknown as number, credit_cts: 0 },
      { piece: "P", date: "2027-01-04", journal: "OD", libelle: "x", compte: "101", debit_cts: 0, credit_cts: "100" as unknown as number },
    ]);
    expect(piece.lignes).toEqual([
      { compte: "512", debit: 100, credit: 0 },
      { compte: "101", debit: 0, credit: 100 },
    ]);
  });
});

describe("lireEtat", () => {
  it("relit un état passé par JSON", () => {
    const relu = lireEtat(JSON.parse(JSON.stringify(etat)));
    expect(relu).toEqual(etat);
    expect(simulerSemaines(relu, 2).rapports).toEqual(simulerSemaines(etat, 2).rapports);
  });

  it("refuse ce qui n'est pas un état de partie", () => {
    const copie = () => JSON.parse(JSON.stringify(etat)) as Record<string, unknown>;
    expect(() => lireEtat(null)).toThrow("illisible");
    expect(() => lireEtat([])).toThrow("illisible");
    expect(() => lireEtat({ ...copie(), version: 2 })).toThrow("illisible");
    expect(() => lireEtat({ ...copie(), semaine: -1 })).toThrow("illisible");
    expect(() => lireEtat({ ...copie(), semaine: 1.5 })).toThrow("illisible");
    expect(() => lireEtat({ ...copie(), soldes: { "512": "beaucoup" } })).toThrow("illisible");
    expect(() => lireEtat({ ...copie(), decisions: null })).toThrow("illisible");
    expect(() => lireEtat({ ...copie(), encaissements: null })).toThrow("illisible");
    expect(() => lireEtat({ ...copie(), marche: undefined })).toThrow("illisible");
  });
});
