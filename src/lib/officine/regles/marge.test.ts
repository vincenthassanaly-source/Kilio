import { describe, expect, it } from "vitest";
import {
  honoraireHt,
  honoraireTtc,
  margeGrossiste,
  margeOfficine,
  margeOfficineExacte,
  pfhtDepuisPrixMedicament,
  prixMedicamentTtc,
  prixPublicTtc,
  tauxTva,
} from "./marge";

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

describe("margeGrossiste", () => {
  it("applique 6,93 % avec plafond de 32,50 € et un plancher de 0,30 € avant le 20 janvier 2027", () => {
    expect(margeGrossiste(10000, "2027-01-19")).toBe(693);
    expect(margeGrossiste(100, "2027-01-19")).toBe(30); // plancher d'avant
    expect(margeGrossiste(100000, "2027-01-19")).toBe(3250);
  });

  it("abaisse le plancher à 0,22 € à partir du 20 janvier 2027 sans toucher au reste", () => {
    expect(margeGrossiste(10000, "2027-01-20")).toBe(693);
    expect(margeGrossiste(100, "2027-01-20")).toBe(22);
    expect(margeGrossiste(46897, "2027-01-20")).toBe(3250); // 468,97 €
    expect(margeGrossiste(100000, "2027-01-20")).toBe(3250);
  });

  it("fait perdre 8 centimes par boîte à bas prix le jour de la réforme", () => {
    expect(margeGrossiste(100, "2027-01-19") - margeGrossiste(100, "2027-01-20")).toBe(8);
  });
});

describe("honoraires", () => {
  it("retrouve les tarifs HT et TTC publiés par ameli et la BDPM", () => {
    const codes = ["HDR", "HDA", "HDE", "HC", "HG", "HB"] as const;
    expect(codes.map((c) => honoraireHt(c, DATE))).toEqual([60, 165, 350, 30, 270, 100]);
    expect(codes.map((c) => honoraireTtc(c, DATE))).toEqual([61, 168, 357, 31, 276, 102]);
  });
});

describe("tauxTva", () => {
  it("renvoie le taux de la catégorie", () => {
    expect(tauxTva("remboursable", DATE)).toBe(0.021);
    expect(tauxTva("non_remboursable_amm", DATE)).toBe(0.1);
  });
});

describe("prix d'une boîte remboursable", () => {
  const entree = { pfht: 10000, categorieTva: "remboursable", date: DATE } as const;

  it("assemble le prix du médicament puis le prix public d'une boîte à 100 € de PFHT", () => {
    // (10000 + 693 grossiste + 590,08 officine) × 1,021 = 11520,02
    expect(prixMedicamentTtc(entree)).toBe(11520);
    // + 1,02 € d'honoraire par boîte
    expect(prixPublicTtc(entree)).toBe(11622);
  });

  it("ajoute l'honoraire demandé (trimestriel : 2,76 €)", () => {
    expect(prixPublicTtc({ ...entree, honoraire: "HG" })).toBe(11520 + 276);
  });

  it("baisse avec le plancher grossiste pour une boîte à bas prix", () => {
    const bas = { pfht: 100, categorieTva: "remboursable" } as const;
    expect(prixMedicamentTtc({ ...bas, date: "2027-01-19" })).toBeGreaterThan(prixMedicamentTtc({ ...bas, date: "2027-01-20" }));
  });
});

describe("pfhtDepuisPrixMedicament", () => {
  it("retrouve exactement le PFHT d'origine (le prix calculé croît strictement)", () => {
    for (let pfht = 0; pfht <= 400000; pfht += 37) {
      const prix = prixMedicamentTtc({ pfht, categorieTva: "remboursable", date: DATE });
      expect(pfhtDepuisPrixMedicament(prix, "remboursable", DATE)).toEqual({ pfht, ecart: 0 });
    }
  });

  it("remonte des prix réels de la BDPM avec au plus 1 centime d'écart", () => {
    // Prix du médicament réels (novembre 2026) : 24,34 € ; 68,68 € ; 12,81 €.
    for (const prix of [2434, 6868, 1281]) {
      const { pfht, ecart } = pfhtDepuisPrixMedicament(prix, "remboursable", "2026-11-29");
      expect(pfht).toBeGreaterThan(0);
      expect(pfht).toBeLessThan(prix);
      expect(ecart === 0 || ecart === 1).toBe(true);
    }
  });

  it("signale un prix impossible (inférieur au plancher des marges) par un écart", () => {
    expect(pfhtDepuisPrixMedicament(10, "remboursable", DATE).ecart).toBeGreaterThan(1);
  });

  it("refuse un prix invalide", () => {
    expect(() => pfhtDepuisPrixMedicament(-1, "remboursable", DATE)).toThrow(RangeError);
    expect(() => pfhtDepuisPrixMedicament(12.5, "remboursable", DATE)).toThrow(RangeError);
  });
});
