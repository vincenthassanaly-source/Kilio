import { describe, expect, it } from "vitest";
import { bilan } from "../compta/etats";
import { verifierBilan, verifierPieces } from "../compta/invariants";
import {
  APPORT_PART_PRIX,
  DELAI_FOURNISSEURS_JOURS,
  STOCK_PART_CA,
  keur,
  multipleEbe,
} from "./cgp";
import { CA_MAXIMUM, CA_MINIMUM, CONDITIONS_PRET, genererOfficine, pieceOuvertureReprise } from "./reprise";
import { TYPOLOGIES, TYPOLOGIES_ORDRE } from "./typologies";

const DATE = "2027-01-04";
const generer = (typologie: (typeof TYPOLOGIES_ORDRE)[number], graine = 1, chiffreAffaires?: number) =>
  genererOfficine({ typologie, graine, dateOuverture: DATE, chiffreAffaires });

describe.each(TYPOLOGIES_ORDRE)("officine de reprise : %s", (type) => {
  const officine = generer(type, 7, TYPOLOGIES[type].caMoyen);
  const piece = pieceOuvertureReprise(officine);

  it("ouvre sur un bilan équilibré, sans anomalie comptable", () => {
    expect(Object.values(officine.soldesOuverture).reduce((s, v) => s + v, 0)).toBe(0);
    expect(verifierPieces([piece])).toEqual([]);
    expect(verifierBilan([piece])).toEqual([]);
    expect(bilan([piece]).equilibre).toBe(true);
    expect(piece.date).toBe(DATE);
    expect(piece.journal).toBe("AN");
  });

  it("valorise le fonds en multiple de l'EBE et fixe l'apport à 17 % du prix", () => {
    const { prixFonds, apport } = officine.acquisition;
    expect(prixFonds).toBe(Math.round(officine.profil.ebe * multipleEbe(officine.chiffreAffaires)));
    expect(Math.abs(apport - prixFonds * APPORT_PART_PRIX)).toBeLessThanOrEqual(1);
  });

  it("finance le reste par un prêt dont le capital boucle le bilan", () => {
    const a = officine.acquisition;
    const totalActif = a.prixFonds + a.materiel + a.stock + a.creancesTiersPayant + a.tresorerieInitiale;
    expect(officine.pret.capital).toBe(totalActif - a.fournisseurs - a.apport);
    expect(officine.soldesOuverture["164"]).toBe(-officine.pret.capital);
    expect(officine.pret).toMatchObject({ ...CONDITIONS_PRET, dateDebut: DATE });
  });

  it("garde un stock de 9,76 % du CA et des dettes fournisseurs de 39 jours d'achats", () => {
    const a = officine.acquisition;
    expect(a.stock / officine.chiffreAffaires).toBeCloseTo(STOCK_PART_CA, 4);
    const joursFournisseurs = (a.fournisseurs / (officine.profil.achatsMarchandises * 1.03)) * 365;
    expect(joursFournisseurs).toBeCloseTo(DELAI_FOURNISSEURS_JOURS, 1);
  });

  it("porte un remboursement d'emprunt de l'ordre de 27 % de la marge brute globale (CGP)", () => {
    const chargeAnnuelle = officine.pret.mensualite * 12;
    const part = chargeAnnuelle / officine.profil.margeBruteGlobale;
    expect(part).toBeGreaterThan(0.2);
    expect(part).toBeLessThan(0.4);
  });

  it("emploie au moins un salarié, par demi-poste", () => {
    expect(officine.effectifEtp).toBeGreaterThanOrEqual(1);
    expect(officine.effectifEtp * 2).toBe(Math.round(officine.effectifEtp * 2));
  });
});

describe("tirage de la taille", () => {
  it("est reproductible pour une même graine et varie d'une graine à l'autre", () => {
    expect(generer("urbain", 42)).toEqual(generer("urbain", 42));
    const tailles = new Set(Array.from({ length: 20 }, (_, i) => generer("urbain", i + 1).chiffreAffaires));
    expect(tailles.size).toBeGreaterThan(10);
  });

  it.each(TYPOLOGIES_ORDRE)("%s : reste à ±12 % de la moyenne du type, au millier d'euros", (type) => {
    const moyenne = TYPOLOGIES[type].caMoyen;
    for (let graine = 1; graine <= 60; graine++) {
      const { chiffreAffaires } = generer(type, graine);
      expect(chiffreAffaires).toBeGreaterThanOrEqual(moyenne * 0.88 - keur(1));
      expect(chiffreAffaires).toBeLessThanOrEqual(moyenne * 1.12 + keur(1));
      expect(chiffreAffaires % keur(1)).toBe(0);
    }
  });

  it("génère toujours une officine reprenable, à l'équilibre comptable", () => {
    for (const type of TYPOLOGIES_ORDRE) {
      for (let graine = 1; graine <= 40; graine++) {
        const officine = generer(type, graine);
        expect(officine.pret.capital).toBeGreaterThan(0);
        expect(verifierBilan([pieceOuvertureReprise(officine)])).toEqual([]);
      }
    }
  });

  it("respecte une taille imposée sans la modifier", () => {
    expect(generer("rural", 1, keur(1800)).chiffreAffaires).toBe(keur(1800));
  });

  it("refuse une taille hors bornes", () => {
    expect(() => generer("rural", 1, CA_MINIMUM - 1)).toThrow(RangeError);
    expect(() => generer("rural", 1, CA_MAXIMUM + 1)).toThrow(RangeError);
    expect(() => generer("rural", 1, 123.5)).toThrow(RangeError);
  });
});

describe("valorisation selon la taille", () => {
  it("applique un multiple d'EBE plus faible à une petite officine", () => {
    const petite = generer("rural", 1, keur(900));
    const grande = generer("rural", 1, keur(3500));
    expect(petite.acquisition.prixFonds / petite.profil.ebe).toBeCloseTo(multipleEbe(keur(900)), 1);
    expect(grande.acquisition.prixFonds / grande.profil.ebe).toBeCloseTo(multipleEbe(keur(3500)), 1);
  });
});
