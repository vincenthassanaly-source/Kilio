import { describe, expect, it } from "vitest";
import type { PointHistorique } from "./dto";
import { resumerPeriode } from "./resume";

const point = (semaine: number, tresorerie: number, alertes: string[] = []): PointHistorique => ({
  semaine,
  debut: "2027-01-04",
  chiffreAffaires: 1000 * semaine,
  margeBruteGlobale: 250 * semaine,
  tresorerie,
  alertes,
});

// Semaines 1 à 6 jouées ; la série résumée est « +4 » depuis la semaine 2.
const historique = [
  point(1, 100),
  point(2, 200),
  point(3, 300, ["Réforme en vigueur : baisse du plancher grossiste."]),
  point(4, 250, ["Réforme en vigueur : baisse du plancher grossiste.", "Stock bas : le taux de service baisse, des ventes sont perdues."]),
  point(5, 400),
  point(6, 500, ["Réforme en vigueur : baisse du plancher grossiste.", "Découvert bancaire : la trésorerie est négative."]),
];

describe("resumerPeriode", () => {
  it("résume la série : nombre de semaines, CA cumulé et évolution depuis la dernière semaine avant la série", () => {
    const r = resumerPeriode(historique, 2, 6)!;
    expect(r.semaines).toBe(4);
    expect(r.chiffreAffaires).toBe(1000 * (3 + 4 + 5 + 6));
    expect(r.evolutions[0]).toEqual({ libelle: "Trésorerie", avant: 200, apres: 500 });
    expect(r.evolutions[1]).toMatchObject({ libelle: "Chiffre d'affaires hebdomadaire", avant: 2000, apres: 6000 });
  });

  it("garde chaque alerte une seule fois, à la première semaine où elle apparaît, dans l'ordre", () => {
    const r = resumerPeriode(historique, 2, 6)!;
    expect(r.alertes).toEqual([
      { semaine: 3, texte: "Réforme en vigueur : baisse du plancher grossiste." },
      { semaine: 4, texte: "Stock bas : le taux de service baisse, des ventes sont perdues." },
      { semaine: 6, texte: "Découvert bancaire : la trésorerie est négative." },
    ]);
  });

  it("n'invente pas de point de départ quand la série part du début de la partie", () => {
    const r = resumerPeriode(historique, 0, 6)!;
    expect(r.semaines).toBe(6);
    expect(r.evolutions.every((e) => e.avant === null)).toBe(true);
  });

  it("ne résume rien pour une seule semaine : le Bord la montre déjà", () => {
    expect(resumerPeriode(historique, 5, 6)).toBeNull();
    expect(resumerPeriode([], 0, 4)).toBeNull();
  });

  it("supporte d'anciens rapports sans alertes", () => {
    const sans: PointHistorique[] = [1, 2, 3].map((s) => ({ semaine: s, debut: "2027-01-04", chiffreAffaires: 10, margeBruteGlobale: 2, tresorerie: 5 }));
    expect(resumerPeriode(sans, 0, 3)!.alertes).toEqual([]);
  });
});
