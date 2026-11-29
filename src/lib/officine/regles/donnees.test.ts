import { describe, expect, it } from "vitest";
import {
  BAREME_MARGE_OFFICINE,
  CATALOGUE_REGLES,
  COTISATIONS_TITULAIRE,
  DEBUT_SIMULABLE,
  HONORAIRES_HT,
  LIBELLES_HONORAIRES,
  MARGE_GROSSISTE,
  PLAFONDS_REMISES,
  TAUX_TVA,
} from "./donnees";
import { resoudre, valeurA, verifierRegles } from "./resoudre";

describe("catalogue de règles", () => {
  it("contient toutes les familles de règles", () => {
    expect(Object.keys(CATALOGUE_REGLES)).toHaveLength(1 + 6 + 5 + 3 + 4);
  });

  it.each(Object.entries(CATALOGUE_REGLES))("« %s » est cohérent (pas de chevauchement, source présente)", (_cle, regles) => {
    expect(verifierRegles(regles)).toEqual([]);
    for (const r of regles) expect(["A", "B", "C", "N"]).toContain(r.confiance);
  });

  it.each(Object.entries(CATALOGUE_REGLES))("« %s » couvre tout le début de partie et au-delà", (_cle, regles) => {
    for (const date of [DEBUT_SIMULABLE, "2027-01-04", "2030-06-15"]) {
      expect(() => resoudre(regles, date)).not.toThrow();
    }
  });
});

describe("barème de marge de l'officine", () => {
  it("a des tranches contiguës et une dernière tranche ouverte", () => {
    const tranches = valeurA(BAREME_MARGE_OFFICINE, "2027-01-04");
    expect(tranches[0].de).toBe(0);
    for (let i = 1; i < tranches.length; i++) expect(tranches[i].de).toBe(tranches[i - 1].jusqua);
    expect(tranches[tranches.length - 1].jusqua).toBeNull();
    expect(tranches[tranches.length - 1].taux).toBe(0);
  });
});

describe("honoraires, TVA, plafonds", () => {
  it("fixe les montants HT d'ameli", () => {
    const montants = Object.fromEntries(
      Object.entries(HONORAIRES_HT).map(([code, regles]) => [code, valeurA(regles, "2027-01-04")]),
    );
    expect(montants).toEqual({ HDR: 60, HDA: 165, HDE: 350, HC: 30, HG: 270, HB: 100 });
  });

  it("libelle chaque honoraire", () => {
    expect(Object.keys(LIBELLES_HONORAIRES).sort()).toEqual(Object.keys(HONORAIRES_HT).sort());
  });

  it("fixe les taux de TVA et les plafonds de remises", () => {
    expect(valeurA(TAUX_TVA.remboursable, "2027-01-04")).toBe(0.021);
    expect(valeurA(TAUX_TVA.parapharmacie, "2027-01-04")).toBe(0.2);
    expect(valeurA(PLAFONDS_REMISES.generique, "2027-01-04")).toBe(0.4);
    expect(valeurA(PLAFONDS_REMISES.biosimilaire, "2027-01-04")).toBe(0.2);
    expect(valeurA(PLAFONDS_REMISES.autre_remboursable, "2027-01-04")).toBe(0.025);
  });
});

describe("marge des grossistes", () => {
  it("ne change que de plancher le 20 janvier 2027", () => {
    expect(valeurA(MARGE_GROSSISTE, "2027-01-19")).toMatchObject({ taux: 0.0693, margeMin: 30, margeMax: 3250 });
    expect(valeurA(MARGE_GROSSISTE, "2027-01-20")).toMatchObject({ taux: 0.0693, margeMin: 22, margeMax: 3250 });
  });
});

describe("cotisations du titulaire", () => {
  it("a des paliers de maladie croissants et des classes de retraite complémentaire ordonnées", () => {
    const p = valeurA(COTISATIONS_TITULAIRE, "2027-01-04");
    const ratios = p.maladie.paliers.map((x) => x.ratioPass);
    expect([...ratios].sort((a, b) => a - b)).toEqual(ratios);
    const classes = p.retraiteComplementaire;
    expect(classes[classes.length - 1].revenuMax).toBeNull();
    for (let i = 1; i < classes.length - 1; i++) {
      expect(classes[i].revenuMax!).toBeGreaterThan(classes[i - 1].revenuMax!);
      expect(classes[i].montant).toBeGreaterThan(classes[i - 1].montant);
    }
  });
});
