import { describe, expect, it } from "vitest";
import { creerAlea, flux, hacher } from "./alea";

function tirer<T>(n: number, f: () => T): T[] {
  return Array.from({ length: n }, f);
}
const moyenne = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const ecartType = (xs: number[]) => {
  const m = moyenne(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length);
};

describe("hacher", () => {
  it("est stable et sensible au texte", () => {
    expect(hacher("a")).toBe(hacher("a"));
    expect(hacher("a")).not.toBe(hacher("b"));
    expect(hacher("")).toBeGreaterThanOrEqual(0);
  });
});

describe("déterminisme", () => {
  it("rejoue exactement la même suite pour la même graine", () => {
    const a = tirer(20, creerAlea(42).suivant);
    const b = tirer(20, creerAlea(42).suivant);
    expect(a).toEqual(b);
  });

  it("verrouille l'algorithme : une dérive casserait toutes les parties sauvegardées", () => {
    expect(tirer(3, flux(2027, 12, "demande").suivant)).toMatchInlineSnapshot(`
      [
        0.5617267056368291,
        0.4195285402238369,
        0.7623659232631326,
      ]
    `);
  });

  it("donne des flux indépendants selon les clés", () => {
    const base = tirer(5, flux(1, 0, "demande").suivant);
    expect(tirer(5, flux(1, 0, "demande").suivant)).toEqual(base);
    expect(tirer(5, flux(1, 1, "demande").suivant)).not.toEqual(base);
    expect(tirer(5, flux(1, 0, "achats").suivant)).not.toEqual(base);
    expect(tirer(5, flux(2, 0, "demande").suivant)).not.toEqual(base);
  });

  it("refuse une graine non entière", () => {
    expect(() => flux(1.5, "x")).toThrow(RangeError);
  });
});

describe("suivant", () => {
  it("reste dans [0, 1) avec une moyenne proche de 0,5", () => {
    const xs = tirer(10000, flux(7, "u").suivant);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(moyenne(xs)).toBeGreaterThan(0.48);
    expect(moyenne(xs)).toBeLessThan(0.52);
  });
});

describe("entier et bernoulli", () => {
  it("couvre les bornes incluses", () => {
    const alea = flux(3, "entier");
    const xs = tirer(2000, () => alea.entier(1, 6));
    expect(Math.min(...xs)).toBe(1);
    expect(Math.max(...xs)).toBe(6);
  });

  it("refuse des bornes invalides", () => {
    expect(() => creerAlea(1).entier(3, 1)).toThrow(RangeError);
    expect(() => creerAlea(1).entier(0.5, 2)).toThrow(RangeError);
  });

  it("respecte la probabilité", () => {
    const alea = flux(4, "b");
    const hits = tirer(10000, () => (alea.bernoulli(0.3) ? 1 : 0));
    expect(moyenne(hits)).toBeGreaterThan(0.28);
    expect(moyenne(hits)).toBeLessThan(0.32);
    expect(() => alea.bernoulli(1.5)).toThrow(RangeError);
  });
});

describe("normale", () => {
  it("approche la moyenne et l'écart-type demandés", () => {
    const alea = flux(5, "n");
    const xs = tirer(20000, () => alea.normale(100, 15));
    expect(moyenne(xs)).toBeGreaterThan(99);
    expect(moyenne(xs)).toBeLessThan(101);
    expect(ecartType(xs)).toBeGreaterThan(14.4);
    expect(ecartType(xs)).toBeLessThan(15.6);
  });
});

describe("poisson", () => {
  it("approche λ pour une petite valeur (Knuth)", () => {
    const alea = flux(6, "p");
    const xs = tirer(20000, () => alea.poisson(4));
    expect(moyenne(xs)).toBeGreaterThan(3.9);
    expect(moyenne(xs)).toBeLessThan(4.1);
    expect(xs.every((x) => Number.isInteger(x) && x >= 0)).toBe(true);
  });

  it("approche λ pour une grande valeur (approximation normale)", () => {
    const alea = flux(8, "p");
    const xs = tirer(5000, () => alea.poisson(400));
    expect(moyenne(xs)).toBeGreaterThan(398);
    expect(moyenne(xs)).toBeLessThan(402);
    expect(xs.every((x) => x >= 0)).toBe(true);
  });

  it("gère λ = 0 et refuse les valeurs invalides", () => {
    expect(creerAlea(1).poisson(0)).toBe(0);
    expect(() => creerAlea(1).poisson(-1)).toThrow(RangeError);
    expect(() => creerAlea(1).poisson(Number.NaN)).toThrow(RangeError);
  });
});

describe("choixPondere", () => {
  it("suit les poids et ignore un poids nul", () => {
    const alea = flux(9, "c");
    const tirages = tirer(10000, () => alea.choixPondere(["a", "b", "c"], [1, 3, 0]));
    const partB = tirages.filter((x) => x === "b").length / tirages.length;
    expect(tirages.includes("c")).toBe(false);
    expect(partB).toBeGreaterThan(0.73);
    expect(partB).toBeLessThan(0.77);
  });

  it("refuse les entrées incohérentes", () => {
    const alea = creerAlea(1);
    expect(() => alea.choixPondere([], [])).toThrow(RangeError);
    expect(() => alea.choixPondere(["a"], [1, 2])).toThrow(RangeError);
    expect(() => alea.choixPondere(["a", "b"], [0, 0])).toThrow(RangeError);
  });
});
