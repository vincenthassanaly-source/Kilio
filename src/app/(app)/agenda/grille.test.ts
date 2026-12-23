import { describe, expect, it } from "vitest";
import { blocsPlusTot, computeInitialScrollTop, heureAvantGrille, pxToMinutes, getTacheBlockStyle } from "./TimeGrid";
import { majusculePremiere, titrePeriode } from "./date-utils";

describe("heureAvantGrille", () => {
  it("détecte les heures avant 06h, y compris au format HH:MM:SS", () => {
    expect(heureAvantGrille("05:30")).toBe(true);
    expect(heureAvantGrille("00:00:00")).toBe(true);
    expect(heureAvantGrille("05:59:00")).toBe(true);
  });

  it("laisse dans la grille 06h et au-delà", () => {
    expect(heureAvantGrille("06:00")).toBe(false);
    expect(heureAvantGrille("14:15:00")).toBe(false);
  });

  it("ne classe pas hors grille une heure absente", () => {
    expect(heureAvantGrille(null)).toBe(false);
  });
});

describe("pxToMinutes", () => {
  it("est l'inverse de la position d'un bloc dans la grille", () => {
    for (const zoom of [0.5, 1, 1.6]) {
      for (const heure of ["06:00", "09:30", "18:45"]) {
        const style = getTacheBlockStyle({ heure, heure_fin: null }, zoom);
        const [h, m] = heure.split(":").map(Number);
        expect(style).not.toBeNull();
        expect(pxToMinutes(style!.top, zoom)).toBeCloseTo(h * 60 + m, 5);
      }
    }
  });
});

describe("computeInitialScrollTop", () => {
  const MIN = (h: number, m = 0) => h * 60 + m;

  it("sans bloc : l'heure visée moins la marge, jamais négatif", () => {
    const haut = computeInitialScrollTop(MIN(10, 50), 1);
    expect(haut).toBeGreaterThan(0);
    expect(computeInitialScrollTop(MIN(6), 1)).toBe(0);
  });

  it("remonte au début d'un bloc que le bord haut couperait", () => {
    const sansBloc = computeInitialScrollTop(MIN(10, 50), 1);
    const bloc = { start: MIN(9), end: MIN(10) };
    const avecBloc = computeInitialScrollTop(MIN(10, 50), 1, [bloc]);
    const topBloc = getTacheBlockStyle({ heure: "09:00", heure_fin: "10:00" }, 1)!.top;
    expect(avecBloc).toBeLessThan(sansBloc);
    // Le haut de la fenêtre tombe juste au-dessus du bloc : son étiquette d'heure reste visible.
    expect(avecBloc).toBeLessThanOrEqual(topBloc);
    expect(topBloc - avecBloc).toBeLessThan(20);
  });

  it("ne bouge pas si aucun bloc n'est coupé", () => {
    const sansBloc = computeInitialScrollTop(MIN(10, 50), 1);
    const loin = { start: MIN(7), end: MIN(8) };
    expect(computeInitialScrollTop(MIN(10, 50), 1, [loin])).toBe(sansBloc);
  });

  it("garde le repère maintenant visible face à un bloc très long", () => {
    const sansBloc = computeInitialScrollTop(MIN(16), 1);
    const journeeLongue = { start: MIN(7), end: MIN(18) };
    expect(computeInitialScrollTop(MIN(16), 1, [journeeLongue])).toBe(sansBloc);
  });

  it("enchaîne les blocs qui se chevauchent", () => {
    const a = { start: MIN(9), end: MIN(10) };
    const b = { start: MIN(8, 30), end: MIN(9, 30) };
    const haut = computeInitialScrollTop(MIN(10, 50), 1, [a, b]);
    const topB = getTacheBlockStyle({ heure: "08:30", heure_fin: "09:30" }, 1)!.top;
    expect(haut).toBeLessThanOrEqual(topB);
  });
});

describe("majusculePremiere", () => {
  it("ne met en majuscule que la première lettre", () => {
    expect(majusculePremiere("lundi 10 novembre")).toBe("Lundi 10 novembre");
  });

  it("accepte la chaîne vide", () => {
    expect(majusculePremiere("")).toBe("");
  });
});

describe("blocsPlusTot", () => {
  const matin = { start: 9 * 60, end: 10 * 60 };
  const soir = { start: 18 * 60, end: 19 * 60 };
  const haut = (heure: string) => getTacheBlockStyle({ heure, heure_fin: null }, 1)!.top;

  it("compte les blocs entièrement au-dessus et vise le premier", () => {
    const { nombre, cible } = blocsPlusTot([soir, matin, { start: 11 * 60, end: 12 * 60 }], 1, haut("16:00"));
    expect(nombre).toBe(2);
    expect(cible).toBeLessThanOrEqual(haut("09:00"));
    expect(haut("09:00") - cible).toBeLessThan(20);
  });

  it("ne compte pas un bloc encore visible en partie", () => {
    expect(blocsPlusTot([matin], 1, haut("09:30")).nombre).toBe(0);
    expect(blocsPlusTot([matin], 1, 0).nombre).toBe(0);
  });
});

describe("titrePeriode", () => {
  it("n'écrit l'année d'un jour que hors de l'année en cours", () => {
    const annee = new Date().getFullYear();
    expect(titrePeriode("jour", new Date(annee, 5, 3))).toMatch(/3 juin$/);
    expect(titrePeriode("jour", new Date(annee + 1, 5, 3))).toMatch(new RegExp(`3 juin ${annee + 1}$`));
  });

  it("semaine dans un seul mois ou à cheval, et mois", () => {
    expect(titrePeriode("semaine", new Date(2026, 11, 23))).toBe("21 – 27 déc. 2026");
    expect(titrePeriode("semaine", new Date(2026, 11, 30))).toBe("28 déc. – 3 janv. 2027");
    expect(titrePeriode("mois", new Date(2026, 11, 23))).toBe("Décembre 2026");
    expect(titrePeriode("liste", new Date(2026, 11, 23))).toBe("");
  });
});
