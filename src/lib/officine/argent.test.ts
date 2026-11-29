import { describe, expect, it } from "vitest";
import {
  appliquerTaux,
  arrondir,
  centimesEnEuros,
  estCentimes,
  eurosEnCentimes,
  formaterEuros,
  repartir,
  sommeCentimes,
} from "./argent";

describe("arrondir", () => {
  it("arrondit la demi-unité en s'éloignant de zéro", () => {
    expect(arrondir(0.5)).toBe(1);
    expect(arrondir(1.5)).toBe(2);
    expect(arrondir(2.5)).toBe(3);
    expect(arrondir(-0.5)).toBe(-1);
    expect(arrondir(-2.5)).toBe(-3);
  });

  it("neutralise le bruit flottant", () => {
    expect(1.005 * 100).not.toBe(100.5); // le piège du flottant
    expect(arrondir(1.005 * 100)).toBe(101);
  });

  it("ne renvoie jamais −0", () => {
    expect(Object.is(arrondir(-0.2), 0)).toBe(true);
  });

  it("refuse une valeur non finie", () => {
    expect(() => arrondir(Number.NaN)).toThrow(RangeError);
    expect(() => arrondir(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("conversions euros ↔ centimes", () => {
  it("convertit sans dérive", () => {
    expect(eurosEnCentimes(19.99)).toBe(1999);
    expect(eurosEnCentimes(0.757)).toBe(76);
    expect(centimesEnEuros(1999)).toBe(19.99);
  });

  it("reconnaît un entier de centimes", () => {
    expect(estCentimes(1999)).toBe(true);
    expect(estCentimes(19.99)).toBe(false);
    expect(estCentimes("12")).toBe(false);
  });
});

describe("appliquerTaux", () => {
  it("retrouve les tarifs TTC d'ameli à partir des tarifs HT (TVA 2,1 %)", () => {
    // 0,60 → 0,61 ; 1,65 → 1,68 ; 3,50 → 3,57 ; 0,30 → 0,31 ; 2,70 → 2,76.
    const ttc = (ht: number) => ht + appliquerTaux(ht, 0.021);
    expect([60, 165, 350, 30, 270].map(ttc)).toEqual([61, 168, 357, 31, 276]);
  });
});

describe("repartir", () => {
  it("ne perd aucun centime", () => {
    expect(repartir(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(repartir(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    expect(repartir(0, [1, 2])).toEqual([0, 0]);
  });

  it("respecte les poids et la conservation de la somme", () => {
    expect(repartir(1000, [1, 3])).toEqual([250, 750]);
    for (const montant of [1, 7, 99, 1001, 123456]) {
      for (const poids of [[1, 1], [1, 2, 3], [5, 0, 5], [0.1, 0.2, 0.7]]) {
        expect(sommeCentimes(repartir(montant, poids))).toBe(montant);
      }
    }
  });

  it("refuse les entrées invalides", () => {
    expect(() => repartir(100, [])).toThrow(RangeError);
    expect(() => repartir(100, [0, 0])).toThrow(RangeError);
    expect(() => repartir(100, [1, -1])).toThrow(RangeError);
    expect(() => repartir(10.5, [1, 1])).toThrow(RangeError);
  });
});

describe("formaterEuros", () => {
  it("formate en français", () => {
    expect(formaterEuros(123456).replace(/\s/g, " ")).toBe("1 234,56 €");
    expect(formaterEuros(61).replace(/\s/g, " ")).toBe("0,61 €");
  });
});
