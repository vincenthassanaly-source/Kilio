import { describe, expect, it } from "vitest";
import { effetDUnReglage, HORIZON_EFFET_SEMAINES } from "./effets";
import { creerEtatInitial } from "./moteur/etat";
import { simulerSemaines } from "./moteur/semaine";
import { genererOfficine } from "./scenarios/reprise";

const etat = creerEtatInitial(genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" }));
const position = { id: "p1", semaine: 0 };

describe("effetDUnReglage", () => {
  it("vaut exactement l'écart entre deux parties jouées par le moteur, l'une avec le réglage, l'autre avec la référence", () => {
    const decisions = { ...etat.decisions, joursStockCible: 60 };
    const effet = effetDUnReglage(position, etat, decisions, "joursStockCible", 44);
    const avec = simulerSemaines({ ...etat, decisions }, HORIZON_EFFET_SEMAINES).etat;
    const sans = simulerSemaines({ ...etat, decisions: { ...decisions, joursStockCible: 44 } }, HORIZON_EFFET_SEMAINES).etat;
    expect(effet.stock).toBe(avec.stockCout - sans.stockCout);
    expect(effet.tresorerie).toBe((avec.soldes["512"] ?? 0) - (sans.soldes["512"] ?? 0));
    expect(effet.stock).toBeGreaterThan(0); // plus de stock visé, plus de stock
    expect(effet.tresorerie).toBeLessThan(0); // et moins de trésorerie
  });

  it("sous le seuil de rupture, le moteur perd des ventes : l'effet le montre (et pas au-dessus)", () => {
    const bas = effetDUnReglage(position, etat, { ...etat.decisions, joursStockCible: 20 }, "joursStockCible", 44);
    expect(bas.chiffreAffaires).toBeLessThan(-10000); // plus de 100 € de ventes perdues
    const haut = effetDUnReglage(position, etat, { ...etat.decisions, joursStockCible: 60 }, "joursStockCible", 44);
    expect(haut.chiffreAffaires).toBe(0); // au-dessus du seuil, le taux de service ne change pas
  });

  it("est nul au niveau de la référence, et ne modifie pas l'état de la partie", () => {
    const avant = JSON.stringify(etat);
    expect(effetDUnReglage(position, etat, etat.decisions, "coefficientPrixNonRemboursable", 1)).toEqual({ stock: 0, tresorerie: 0, chiffreAffaires: 0, marge: 0 });
    expect(JSON.stringify(etat)).toBe(avant);
  });

  it("un prix plus haut fait gagner de la marge et perdre du volume ; l'achat direct fait gagner de la marge", () => {
    const prix = effetDUnReglage(position, etat, { ...etat.decisions, coefficientPrixNonRemboursable: 1.1 }, "coefficientPrixNonRemboursable", 1);
    expect(prix.marge).toBeGreaterThan(0);
    const direct = effetDUnReglage(position, etat, { ...etat.decisions, partDirectGeneriques: 0.8 }, "partDirectGeneriques", 0);
    expect(direct.marge).toBeGreaterThan(0);
  });

  it("le cache distingue deux passages par la même semaine (retour arrière puis autres semaines jouées)", () => {
    const decisions = { ...etat.decisions, joursStockCible: 60 };
    const autreEtat = simulerSemaines(etat, 1).etat;
    const ici = effetDUnReglage({ id: "p2", semaine: 1, majLe: "a" }, autreEtat, decisions, "joursStockCible", 44);
    const ailleurs = effetDUnReglage({ id: "p2", semaine: 1, majLe: "b" }, { ...autreEtat, stockCout: autreEtat.stockCout * 2 }, decisions, "joursStockCible", 44);
    expect(ailleurs).not.toEqual(ici);
  });
});
