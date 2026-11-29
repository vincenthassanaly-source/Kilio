import { describe, expect, it } from "vitest";
import { resoudre, valeurA, verifierRegles } from "./resoudre";
import type { RegleDatee } from "./types";

const source = { libelle: "Test" };
const regle = (valableDu: string, valableAu: string | null, valeur: number): RegleDatee<number> => ({
  valableDu,
  valableAu,
  valeur,
  source,
  confiance: "A",
});

describe("resoudre", () => {
  const regles = [regle("2020-01-01", "2026-12-31", 1), regle("2027-01-01", null, 2)];

  it("choisit la règle en vigueur, bornes incluses", () => {
    expect(valeurA(regles, "2020-01-01")).toBe(1);
    expect(valeurA(regles, "2026-12-31")).toBe(1);
    expect(valeurA(regles, "2027-01-01")).toBe(2);
    expect(valeurA(regles, "2040-06-01")).toBe(2);
  });

  it("renvoie la règle complète, source comprise", () => {
    expect(resoudre(regles, "2027-05-01").source.libelle).toBe("Test");
  });

  it("lève s'il n'y a aucune règle ou si elles se chevauchent", () => {
    expect(() => resoudre(regles, "2019-12-31")).toThrow(RangeError);
    expect(() => resoudre([regle("2020-01-01", null, 1), regle("2021-01-01", null, 2)], "2022-01-01")).toThrow(RangeError);
  });
});

describe("verifierRegles", () => {
  it("accepte un jeu cohérent", () => {
    expect(verifierRegles([regle("2020-01-01", "2026-12-31", 1), regle("2027-01-01", null, 2)])).toEqual([]);
  });

  it("détecte chevauchement, période inversée, date mal formée et source absente", () => {
    expect(verifierRegles([regle("2020-01-01", null, 1), regle("2021-01-01", null, 2)])).toHaveLength(1);
    expect(verifierRegles([regle("2020-01-01", "2026-12-31", 1), regle("2026-12-31", null, 2)])).toHaveLength(1);
    expect(verifierRegles([regle("2021-01-01", "2020-01-01", 1)])).toHaveLength(1);
    expect(verifierRegles([regle("2021/01/01", null, 1)])).not.toEqual([]);
    expect(verifierRegles([{ ...regle("2021-01-01", null, 1), source: { libelle: " " } }])).toHaveLength(1);
  });
});
