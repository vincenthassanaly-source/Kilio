import { describe, expect, it } from "vitest";
import { honoraireHt, honoraireTtc, margeGrossiste, margeOfficine, margeOfficineExacte, prixPublicTtc, tauxTva } from "./marge";

const DATE = "2027-02-01";

describe("margeOfficineExacte (barème de l'arrêté du 12 novembre 2018)", () => {
  it("applique chaque taux à sa tranche", () => {
    expect(margeOfficineExacte(0, DATE)).toBe(0);
    expect(margeOfficineExacte(191, DATE)).toBeCloseTo(19.1, 6); // 1,91 € × 10 %
    // 10 € : 1,91 × 10 % + 8,09 × 7 % = 0,7573 €
    expect(margeOfficineExacte(1000, DATE)).toBeCloseTo(75.73, 6);
    // 100 € : + 20,99 × 7 % + 77,10 × 5,5 % = 5,9008 €
    expect(margeOfficineExacte(10000, DATE)).toBeCloseTo(590.08, 6);
  });

  it("plafonne la marge au-delà de 1 930 € (taux 0 %)", () => {
    // 1 930 € : 97,6508 €
    expect(margeOfficineExacte(193000, DATE)).toBeCloseTo(9765.08, 6);
    expect(margeOfficineExacte(200000, DATE)).toBeCloseTo(9765.08, 6);
    expect(margeOfficineExacte(5000000, DATE)).toBeCloseTo(9765.08, 6);
  });

  it("croît avec le prix", () => {
    let precedente = -1;
    for (let pfht = 0; pfht <= 250000; pfht += 977) {
      const marge = margeOfficineExacte(pfht, DATE);
      expect(marge).toBeGreaterThanOrEqual(precedente);
      precedente = marge;
    }
  });

  it("refuse un prix négatif ou non fini", () => {
    expect(() => margeOfficineExacte(-1, DATE)).toThrow(RangeError);
    expect(() => margeOfficineExacte(Number.NaN, DATE)).toThrow(RangeError);
  });
});

describe("margeOfficine", () => {
  it("arrondit au centime", () => {
    expect(margeOfficine(1000, DATE)).toBe(76);
    expect(margeOfficine(10000, DATE)).toBe(590);
    expect(margeOfficine(200000, DATE)).toBe(9765);
  });
});

describe("margeGrossiste (arrêté du 3 août 2026)", () => {
  it("est inconnue avant le 20 janvier 2027", () => {
    expect(margeGrossiste(10000, "2027-01-19")).toBeNull();
  });

  it("applique 6,93 % avec plancher de 0,22 € et plafond de 32,50 €", () => {
    expect(margeGrossiste(10000, "2027-01-20")).toBe(693);
    expect(margeGrossiste(100, "2027-01-20")).toBe(22); // plancher
    expect(margeGrossiste(46897, "2027-01-20")).toBe(3250); // 468,97 €
    expect(margeGrossiste(100000, "2027-01-20")).toBe(3250); // plafond
  });
});

describe("honoraires", () => {
  it("retrouve les tarifs HT et TTC publiés par ameli", () => {
    expect((["HDR", "HDA", "HDE", "HC", "HG"] as const).map((c) => honoraireHt(c, DATE))).toEqual([60, 165, 350, 30, 270]);
    expect((["HDR", "HDA", "HDE", "HC", "HG"] as const).map((c) => honoraireTtc(c, DATE))).toEqual([61, 168, 357, 31, 276]);
  });
});

describe("tauxTva", () => {
  it("renvoie le taux de la catégorie", () => {
    expect(tauxTva("remboursable", DATE)).toBe(0.021);
    expect(tauxTva("non_remboursable_amm", DATE)).toBe(0.1);
  });
});

describe("prixPublicTtc", () => {
  it("assemble la chaîne de prix d'une boîte à 100 € de PFHT", () => {
    // (10000 + 693 grossiste + 590 officine + 102 honoraire) × 1,021 = 11624
    expect(prixPublicTtc({ pfht: 10000, honoraireBoite: 102, categorieTva: "remboursable", date: DATE })).toBe(11624);
  });

  it("renvoie null tant que le barème grossiste est inconnu", () => {
    expect(prixPublicTtc({ pfht: 10000, honoraireBoite: 102, categorieTva: "remboursable", date: "2027-01-05" })).toBeNull();
  });
});
