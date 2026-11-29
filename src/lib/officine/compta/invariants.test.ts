import { describe, expect, it } from "vitest";
import { ecritureOuverture, ecritureVentes, type Piece } from "./ecritures";
import { verifierBilan, verifierPiece, verifierPieces, verifierPlan, verifierResultat } from "./invariants";

const piece = (id: string, lignes: Piece["lignes"], date = "2027-02-01"): Piece => ({ id, date, journal: "OD", libelle: "Test", lignes });
const valide = piece("OK", [
  { compte: "512", debit: 100, credit: 0 },
  { compte: "7071", debit: 0, credit: 100 },
]);

describe("verifierPiece", () => {
  it("accepte une pièce équilibrée", () => {
    expect(verifierPiece(valide)).toEqual([]);
  });

  it("détecte une pièce déséquilibrée", () => {
    const p = piece("KO", [
      { compte: "512", debit: 100, credit: 0 },
      { compte: "7071", debit: 0, credit: 50 },
    ]);
    expect(verifierPiece(p)).toEqual([expect.stringContaining("déséquilibrée")]);
  });

  it("détecte un compte inconnu, une ligne à deux sens, un montant invalide, une date et un identifiant invalides", () => {
    expect(verifierPiece(piece("K1", [{ compte: "999", debit: 10, credit: 0 }, { compte: "512", debit: 0, credit: 10 }]))).toContainEqual(
      expect.stringContaining("compte inconnu"),
    );
    expect(verifierPiece(piece("K2", [{ compte: "512", debit: 10, credit: 10 }, { compte: "7071", debit: 0, credit: 0 }]))).toContainEqual(
      expect.stringContaining("un seul sens"),
    );
    expect(verifierPiece(piece("K3", [{ compte: "512", debit: -10, credit: 0 }, { compte: "7071", debit: 0, credit: -10 }]))).toContainEqual(
      expect.stringContaining("montant invalide"),
    );
    expect(verifierPiece(piece("K4", valide.lignes, "01/02/2027"))).toContainEqual(expect.stringContaining("date invalide"));
    expect(verifierPiece(piece("", valide.lignes))).toContainEqual(expect.stringContaining("identifiant vide"));
  });

  it("exige au moins deux lignes et des montants entiers", () => {
    expect(verifierPiece(piece("K5", [{ compte: "512", debit: 10, credit: 0 }]))).toContainEqual(expect.stringContaining("moins de deux lignes"));
    expect(
      verifierPiece(piece("K6", [{ compte: "512", debit: 10.5, credit: 0 }, { compte: "7071", debit: 0, credit: 10.5 }])),
    ).toContainEqual(expect.stringContaining("montant invalide"));
  });
});

describe("verifierPieces", () => {
  it("accepte un journal cohérent", () => {
    expect(verifierPieces([valide, { ...valide, id: "OK2" }])).toEqual([]);
  });

  it("détecte les identifiants en double et préfixe les anomalies par pièce", () => {
    const problemes = verifierPieces([valide, valide]);
    expect(problemes).toEqual(["OK : identifiant en double"]);
    const desequilibree = piece("KO", [
      { compte: "512", debit: 100, credit: 0 },
      { compte: "7071", debit: 0, credit: 50 },
    ]);
    expect(verifierPieces([desequilibree]).some((p) => p.startsWith("KO : "))).toBe(true);
    expect(verifierPieces([desequilibree]).some((p) => p.includes("journal déséquilibré"))).toBe(true);
  });
});

describe("verifierBilan et verifierResultat", () => {
  const pieces = [
    ecritureOuverture({ id: "AN-1", date: "2027-01-04", soldes: { "512": 10000, "101": -10000 } }),
    ecritureVentes({
      id: "VE-1",
      date: "2027-01-10",
      lignes: [{ compte: "7071", ht: 100000, categorieTva: "remboursable" }],
      tiersPayantAmo: 80000,
      tiersPayantAmc: 0,
    }),
  ];

  it("passent sur des écritures générées par le moteur", () => {
    expect(verifierBilan(pieces)).toEqual([]);
    expect(verifierResultat(pieces)).toEqual([]);
    expect(verifierBilan([])).toEqual([]);
  });

  it("détectent un bilan déséquilibré (pièce non équilibrée)", () => {
    const bancal = piece("KO", [
      { compte: "512", debit: 100, credit: 0 },
      { compte: "7071", debit: 0, credit: 50 },
    ]);
    expect(verifierBilan([bancal])).toEqual([expect.stringContaining("bilan déséquilibré")]);
  });

  it("détectent un compte de charge absent du compte de résultat", () => {
    const horsPlan = piece("HP", [
      { compte: "699", debit: 100, credit: 0 },
      { compte: "512", debit: 0, credit: 100 },
    ]);
    expect(verifierResultat([horsPlan])).toEqual([expect.stringContaining("compte de résultat incomplet")]);
  });
});

describe("verifierPlan", () => {
  it("valide le plan comptable", () => {
    expect(verifierPlan()).toEqual([]);
  });
});
