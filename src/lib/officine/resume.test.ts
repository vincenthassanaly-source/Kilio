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
    // Moyennes par semaine, et non deux semaines isolées : période 3 à 6 (moyenne 4 500) contre les semaines 1 et 2 (moyenne 1 500).
    expect(r.evolutions[1]).toMatchObject({ libelle: "Chiffre d'affaires moyen par semaine", avant: 1500, apres: 4500 });
    expect(r.reference).toEqual({ type: "semaines", nombre: 2 });
  });

  it("compare des moyennes : une dernière semaine fériée ne fait plus lire une chute de la période", () => {
    const pleine = (semaine: number, ca: number, joursOuvres = 6): PointHistorique => ({
      semaine,
      debut: `2027-0${Math.min(semaine, 9)}-01`,
      chiffreAffaires: ca,
      margeBruteGlobale: ca / 4,
      tresorerie: 0,
      joursOuvres,
    });
    // Quatre semaines à 50 000, puis une série de 4 dont la dernière, fériée, ne fait que 31 000.
    const h = [pleine(1, 50000), pleine(2, 50000), pleine(3, 50000), pleine(4, 50000), pleine(5, 50000), pleine(6, 50000), pleine(7, 50000), pleine(8, 31000, 4)];
    const r = resumerPeriode(h, 4, 8)!;
    const ca = r.evolutions[1];
    expect(ca.avant).toBe(50000);
    expect(ca.apres).toBe(Math.round((50000 * 3 + 31000) / 4)); // −9,5 % et non −38 %
    expect(r.semainesIncompletes).toEqual([{ semaine: 8, debut: h[7].debut, joursOuvres: 4 }]);
  });

  it("garde chaque alerte une seule fois, à la première semaine où elle apparaît, dans l'ordre, avec sa durée", () => {
    const r = resumerPeriode(historique, 2, 6)!;
    expect(r.alertes).toEqual([
      { semaine: 3, derniere: 6, nombre: 3, texte: "Réforme en vigueur : baisse du plancher grossiste." },
      { semaine: 4, derniere: 4, nombre: 1, texte: "Stock bas : le taux de service baisse, des ventes sont perdues." },
      { semaine: 6, derniere: 6, nombre: 1, texte: "Découvert bancaire : la trésorerie est négative." },
    ]);
  });

  it("n'invente pas de point de départ quand la série part du début de la partie et que la reprise est inconnue", () => {
    const r = resumerPeriode(historique, 0, 6)!;
    expect(r.semaines).toBe(6);
    expect(r.evolutions.every((e) => e.avant === null)).toBe(true);
    expect(r.reference).toBeNull();
  });

  it("part de la situation de reprise quand la série commence à la semaine 0", () => {
    const r = resumerPeriode(historique, 0, 6, { tresorerie: 40, chiffreAffairesHebdo: 900, margeHebdo: 230 })!;
    expect(r.evolutions[0]).toEqual({ libelle: "Trésorerie", avant: 40, apres: 500 });
    expect(r.evolutions[1].avant).toBe(900);
    expect(r.evolutions[2].avant).toBe(230);
    expect(r.reference).toEqual({ type: "reprise" });
  });

  it("ne résume rien pour une seule semaine : « Ma semaine » la montre déjà", () => {
    expect(resumerPeriode(historique, 5, 6)).toBeNull();
    expect(resumerPeriode([], 0, 4)).toBeNull();
  });

  it("supporte d'anciens rapports sans alertes", () => {
    const sans: PointHistorique[] = [1, 2, 3].map((s) => ({ semaine: s, debut: "2027-01-04", chiffreAffaires: 10, margeBruteGlobale: 2, tresorerie: 5 }));
    expect(resumerPeriode(sans, 0, 3)!.alertes).toEqual([]);
  });
});
