import { describe, expect, it } from "vitest";
import {
  CONDITIONS_DEFAUT,
  conditionsEffectives,
  coutBoite,
  margeBoite,
  pfhtDepuisPrixVenteHt,
  prixVenteHt,
  remiseBoite,
} from "./prix";

const AVANT_REFORME = "2027-01-04";
const APRES_REFORME = "2027-02-01";

describe("prixVenteHt", () => {
  it("ajoute les marges du grossiste et de l'officine au PFHT", () => {
    // PFHT 10 € : grossiste 0,693 € (6,93 %), officine 0,7573 €
    expect(prixVenteHt(1000, APRES_REFORME)).toBeCloseTo(1000 + 69.3 + 75.73, 6);
  });

  it("applique le plancher de marge grossiste, qui baisse de 8 centimes le 20 janvier 2027", () => {
    expect(prixVenteHt(100, AVANT_REFORME) - prixVenteHt(100, APRES_REFORME)).toBeCloseTo(8, 6);
  });
});

describe("pfhtDepuisPrixVenteHt", () => {
  it("retrouve le PFHT d'origine", () => {
    for (const pfht of [50, 280, 1000, 25000, 250000]) {
      expect(pfhtDepuisPrixVenteHt(prixVenteHt(pfht, APRES_REFORME), APRES_REFORME)).toBeCloseTo(pfht, 4);
    }
  });
});

describe("conditionsEffectives", () => {
  it("plafonne les remises aux limites légales et borne la part d'achat direct", () => {
    const e = conditionsEffectives({ remiseGeneriques: 0.9, remiseAutres: 0.1, partDirectGeneriques: 3 }, APRES_REFORME);
    expect(e).toEqual({ remiseGeneriques: 0.4, remiseAutres: 0.025, partDirectGeneriques: 1 });
    expect(conditionsEffectives({ remiseGeneriques: -1, remiseAutres: -1, partDirectGeneriques: -1 }, APRES_REFORME)).toEqual({
      remiseGeneriques: 0,
      remiseAutres: 0,
      partDirectGeneriques: 0,
    });
  });
});

describe("margeBoite", () => {
  it("remboursable standard : marge du barème + 1 % de remise", () => {
    // PFHT 10 € : 0,7573 € + 1 % × 10 € = 0,8573 €
    expect(margeBoite("standard", 1000, APRES_REFORME, CONDITIONS_DEFAUT)).toBeCloseTo(75.73 + 10, 6);
  });

  it("générique : barème + remise de 28 % + moitié de la marge grossiste conservée (achat direct)", () => {
    // PFHT 2,80 € : barème 0,2533 € ; remise 0,784 € ; marge grossiste (plancher 0,30 €) conservée à 50 % : 0,15 €
    expect(margeBoite("generiques", 280, AVANT_REFORME, CONDITIONS_DEFAUT)).toBeCloseTo(25.33 + 78.4 + 15, 2);
  });

  it("générique : la remise négociée est plafonnée à 40 % du PFHT", () => {
    const conditions = { ...CONDITIONS_DEFAUT, remiseGeneriques: 0.9, partDirectGeneriques: 0 };
    expect(remiseBoite("generiques", 1000, APRES_REFORME, conditions)).toBeCloseTo(400, 6);
  });

  it("l'achat direct rapporte la marge du grossiste, qui est celle que la réforme de 2027 réduit", () => {
    const direct = { ...CONDITIONS_DEFAUT, partDirectGeneriques: 1 };
    const gros = { ...CONDITIONS_DEFAUT, partDirectGeneriques: 0 };
    expect(margeBoite("generiques", 100, AVANT_REFORME, direct) - margeBoite("generiques", 100, AVANT_REFORME, gros)).toBeCloseTo(30, 6);
    expect(margeBoite("generiques", 100, APRES_REFORME, direct) - margeBoite("generiques", 100, APRES_REFORME, gros)).toBeCloseTo(22, 6);
  });

  it("une spécialité chère rapporte une marge unitaire élevée mais un faible taux", () => {
    const marge = margeBoite("chers", 25000, APRES_REFORME, CONDITIONS_DEFAUT);
    expect(marge).toBeGreaterThan(1500);
    expect(marge / prixVenteHt(25000, APRES_REFORME)).toBeLessThan(0.07);
  });
});

describe("coutBoite", () => {
  it("vaut le prix de vente moins la marge", () => {
    const cout = coutBoite("standard", 1000, APRES_REFORME, CONDITIONS_DEFAUT);
    expect(cout + margeBoite("standard", 1000, APRES_REFORME, CONDITIONS_DEFAUT)).toBeCloseTo(prixVenteHt(1000, APRES_REFORME), 8);
  });
});
