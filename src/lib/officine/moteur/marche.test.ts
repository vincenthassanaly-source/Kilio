import { describe, expect, it } from "vitest";
import { honoraireHt } from "../regles/marge";
import { genererOfficine } from "../scenarios/reprise";
import { TYPOLOGIES, TYPOLOGIES_ORDRE } from "../scenarios/typologies";
import { BOITES_PAR_ORDONNANCE, construireMarche } from "./marche";
import { CONDITIONS_DEFAUT, margeBoite } from "./prix";

const DATE = "2027-01-04";

describe.each(TYPOLOGIES_ORDRE)("marché : %s", (type) => {
  const officine = genererOfficine({ typologie: type, graine: 3, dateOuverture: DATE, chiffreAffaires: TYPOLOGIES[type].caMoyen });
  const marche = construireMarche(officine);
  const { profil } = officine;
  const segments = Object.values(marche.remboursables);

  it("répartit les ventes sans perdre un centime", () => {
    const ventes = segments.reduce((s, x) => s + x.ventesAnnuelles, 0) + marche.otcAnnuel + marche.paraAnnuel;
    expect(ventes).toBe(profil.ventes);
  });

  it("retrouve les parts sourcées : 42,13 % du remboursable en spécialités chères, parapharmacie à 8 % du CA", () => {
    const remboursable = segments.reduce((s, x) => s + x.ventesAnnuelles, 0);
    expect(marche.remboursables.chers.ventesAnnuelles / remboursable).toBeCloseTo(0.4213, 3);
    expect(marche.paraAnnuel / profil.chiffreAffaires).toBeCloseTo(0.08, 3);
  });

  it("déduit les boîtes des honoraires de dispensation CGP (par boîte + par ordonnance)", () => {
    const boites = segments.reduce((s, x) => s + x.boitesAnnuelles, 0);
    const honoraires = boites * honoraireHt("HB", DATE) + marche.ordonnancesAnnuelles * marche.honoraireOrdonnanceMoyen;
    expect(Math.abs(honoraires - profil.honorairesDispensation) / profil.honorairesDispensation).toBeLessThan(0.001);
    expect(marche.ordonnancesAnnuelles).toBeCloseTo(boites / BOITES_PAR_ORDONNANCE, 5);
  });

  it("boucle exactement la marge commerciale du profil avec un taux de marge crédible sur la vente libre", () => {
    const margeRemboursable = (Object.entries(marche.remboursables) as [keyof typeof marche.remboursables, (typeof segments)[number]][]).reduce(
      (s, [segment, x]) => s + x.boitesAnnuelles * margeBoite(segment, x.pfht, DATE, CONDITIONS_DEFAUT),
      0,
    );
    const margeLibre = marche.tauxMargeNonRemboursable * (marche.otcAnnuel + marche.paraAnnuel);
    expect(Math.abs(margeRemboursable + margeLibre - profil.margeCommerciale)).toBeLessThan(2);
    expect(marche.tauxMargeNonRemboursable).toBeGreaterThan(0.2);
    expect(marche.tauxMargeNonRemboursable).toBeLessThan(0.5);
  });

  it("donne un prix fabricant moyen plausible aux remboursables courants (2 à 30 €)", () => {
    expect(marche.remboursables.standard.pfht).toBeGreaterThan(200);
    expect(marche.remboursables.standard.pfht).toBeLessThan(3000);
  });
});

describe("marché : robustesse", () => {
  it("se construit pour de nombreuses tailles et graines", () => {
    for (const type of TYPOLOGIES_ORDRE) {
      for (let graine = 1; graine <= 30; graine++) {
        const officine = genererOfficine({ typologie: type, graine, dateOuverture: DATE });
        expect(() => construireMarche(officine)).not.toThrow();
      }
    }
  });
});
