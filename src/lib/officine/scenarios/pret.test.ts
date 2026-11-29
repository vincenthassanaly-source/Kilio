import { describe, expect, it } from "vitest";
import { creerPret, echeancier } from "./pret";

const MILLION = 100000000; // 1 000 000 € en centimes

describe("creerPret", () => {
  it("calcule la mensualité d'un million d'euros à 4 % sur 12 ans (environ 8 755 €)", () => {
    const pret = creerPret({ capital: MILLION, tauxAnnuel: 0.04, dureeMois: 144, dateDebut: "2027-01-04" });
    expect(pret.mensualite).toBeGreaterThan(875400);
    expect(pret.mensualite).toBeLessThan(875700);
  });

  it("gère un taux nul", () => {
    expect(creerPret({ capital: 120000, tauxAnnuel: 0, dureeMois: 12, dateDebut: "2027-01-04" }).mensualite).toBe(10000);
  });

  it("refuse des paramètres invalides", () => {
    const ok = { capital: 1000, tauxAnnuel: 0.04, dureeMois: 12, dateDebut: "2027-01-04" };
    expect(() => creerPret({ ...ok, capital: 0 })).toThrow(RangeError);
    expect(() => creerPret({ ...ok, tauxAnnuel: -0.01 })).toThrow(RangeError);
    expect(() => creerPret({ ...ok, dureeMois: 0 })).toThrow(RangeError);
    expect(() => creerPret({ ...ok, capital: 10.5 })).toThrow(RangeError);
  });
});

describe("echeancier", () => {
  const pret = creerPret({ capital: MILLION, tauxAnnuel: 0.04, dureeMois: 144, dateDebut: "2027-01-04" });
  const lignes = echeancier(pret);

  it("rembourse exactement le capital emprunté et finit à zéro", () => {
    expect(lignes).toHaveLength(144);
    expect(lignes.reduce((s, l) => s + l.capital, 0)).toBe(MILLION);
    expect(lignes[143].restant).toBe(0);
  });

  it("charge d'abord des intérêts, puis amortit de plus en plus de capital", () => {
    expect(lignes[0].interets).toBe(333333); // 1 000 000 × 4 % / 12 = 3 333,33 €
    expect(lignes[0].capital).toBe(pret.mensualite - 333333);
    expect(lignes[100].capital).toBeGreaterThan(lignes[0].capital);
    expect(lignes[100].interets).toBeLessThan(lignes[0].interets);
    for (let i = 1; i < lignes.length; i++) expect(lignes[i].restant).toBeLessThan(lignes[i - 1].restant);
  });

  it("échelonne les échéances en fin de mois, à partir du mois suivant le déblocage", () => {
    // Prêt débloqué le 4 janvier 2027 : première échéance fin février.
    expect(lignes[0].date).toBe("2027-02-28");
    expect(lignes[1].date).toBe("2027-03-31");
    expect(lignes[10].date).toBe("2027-12-31");
    expect(lignes[11].date).toBe("2028-01-31");
    expect(lignes[12].date).toBe("2028-02-29"); // année bissextile
    expect(lignes[143].date).toBe("2039-01-31");
  });

  it("ajuste la dernière échéance sans dériver de plus de quelques centimes", () => {
    const derniere = lignes[143];
    expect(Math.abs(derniere.total - pret.mensualite)).toBeLessThan(200);
    expect(lignes.every((l) => l.total === l.capital + l.interets)).toBe(true);
  });

  it("rembourse à intérêt nul en parts égales", () => {
    const sansInteret = echeancier(creerPret({ capital: 120000, tauxAnnuel: 0, dureeMois: 12, dateDebut: "2027-11-15" }));
    expect(sansInteret.every((l) => l.interets === 0 && l.capital === 10000)).toBe(true);
    expect(sansInteret[0].date).toBe("2027-12-31");
    expect(sansInteret[1].date).toBe("2028-01-31");
  });
});
